/**
 * Règles pures de modification et suppression conditionnelle des comptes — GERETOU
 * Module pur (SqlDb) exécutable sous Expo et sous Node.
 */

import type { Account, AccountSubType, AccountType } from '../../types/database.ts';

export interface SqlDb {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<void>;
}

export class AccountCoreError extends Error {}

export interface AccountConditions {
  exists: boolean;
  account: Account | null;
  balance: number;
  activeAccountCount: number;
  transactionCount: number;
  activeProjectCount: number;
  deadlineCount: number;
  canModifyBalanceDirectly: boolean;
  canArchive: boolean;
  canHardDelete: boolean;
  reasons: string[];
}

export async function inspectAccountConditions(
  db: SqlDb,
  userId: string,
  accountId: string
): Promise<AccountConditions> {
  const account = await db.get<Account>(
    'SELECT * FROM accounts WHERE id = ? AND user_id = ? AND is_archived = 0;',
    [accountId, userId]
  );
  if (!account) {
    return {
      exists: false,
      account: null,
      balance: 0,
      activeAccountCount: 0,
      transactionCount: 0,
      activeProjectCount: 0,
      deadlineCount: 0,
      canModifyBalanceDirectly: false,
      canArchive: false,
      canHardDelete: false,
      reasons: ['Compte introuvable ou déjà clôturé.'],
    };
  }

  const activeRow = await db.get<{ n: number }>(
    'SELECT COUNT(*) AS n FROM accounts WHERE user_id = ? AND is_archived = 0;',
    [userId]
  );
  const txRow = await db.get<{ n: number }>(
    'SELECT COUNT(*) AS n FROM transactions WHERE user_id = ? AND (account_id = ? OR destination_account_id = ?);',
    [userId, accountId, accountId]
  );
  const projRow = await db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM projects WHERE user_id = ? AND account_vault_id = ? AND status IN ('IDEA', 'ACTIVE');",
    [userId, accountId]
  );
  const dlRow = await db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM deadlines WHERE user_id = ? AND account_id = ? AND status = 'PENDING';",
    [userId, accountId]
  );

  const activeAccountCount = activeRow?.n ?? 0;
  const transactionCount = txRow?.n ?? 0;
  const activeProjectCount = projRow?.n ?? 0;
  const deadlineCount = dlRow?.n ?? 0;

  const reasons: string[] = [];
  if (activeAccountCount <= 1) {
    reasons.push('Impossible de supprimer votre dernier compte actif.');
  }
  if (account.balance !== 0) {
    reasons.push(
      account.balance > 0
        ? `Le compte contient encore ${account.balance} FCFA (transférer d'abord le solde à 0 FCFA).`
        : `Le compte est à découvert (${account.balance} FCFA). Équilibrez-le à 0 FCFA avant clôture.`
    );
  }
  if (activeProjectCount > 0) {
    reasons.push(`Ce compte est lié à ${activeProjectCount} projet(s) d'épargne actif(s).`);
  }

  const canArchive = reasons.length === 0;
  const canHardDelete =
    canArchive && transactionCount === 0 && activeProjectCount === 0 && deadlineCount === 0;
  const canModifyBalanceDirectly = transactionCount === 0;

  return {
    exists: true,
    account,
    balance: account.balance,
    activeAccountCount,
    transactionCount,
    activeProjectCount,
    deadlineCount,
    canModifyBalanceDirectly,
    canArchive,
    canHardDelete,
    reasons,
  };
}

export async function updateAccountDetails(
  db: SqlDb,
  userId: string,
  accountId: string,
  params: { name: string; type: AccountType; subType: AccountSubType; balance?: number }
): Promise<Account> {
  const cond = await inspectAccountConditions(db, userId, accountId);
  if (!cond.exists || !cond.account) {
    throw new AccountCoreError('Compte introuvable.');
  }

  const cleanName = params.name.trim();
  if (cleanName.length < 2) {
    throw new AccountCoreError('Le nom du compte doit contenir au moins 2 caractères.');
  }

  const dup = await db.get<{ id: string }>(
    'SELECT id FROM accounts WHERE user_id = ? AND is_archived = 0 AND id != ? AND LOWER(name) = LOWER(?) LIMIT 1;',
    [userId, accountId, cleanName]
  );
  if (dup) {
    throw new AccountCoreError('Un autre compte actif porte déjà ce nom.');
  }

  // Condition stricte sur la modification directe du solde
  let nextBalance = cond.account.balance;
  if (params.balance !== undefined && Math.round(params.balance) !== Math.round(cond.account.balance)) {
    if (!cond.canModifyBalanceDirectly) {
      throw new AccountCoreError(
        `Solde verrouillé : ce compte possède déjà ${cond.transactionCount} opération(s). Utilisez Entrée, Dépense ou Virement pour modifier le solde.`
      );
    }
    nextBalance = Math.round(params.balance);
  }

  // Condition sur le sous-type si coffre d'un projet actif
  if (cond.activeProjectCount > 0 && params.subType === 'MAIN') {
    throw new AccountCoreError(
      'Ce compte sert de coffre à un projet actif et ne peut pas devenir un compte courant.'
    );
  }

  const now = new Date().toISOString();
  await db.run(
    `UPDATE accounts SET name = ?, type = ?, sub_type = ?, balance = ?, updated_at = ?
     WHERE id = ? AND user_id = ?;`,
    [cleanName, params.type, params.subType, nextBalance, now, accountId, userId]
  );

  await db.run(
    `INSERT INTO sync_queue (mutation_id, table_name, operation, record_id, payload, timestamp, status)
     VALUES (?, 'accounts', 'UPDATE', ?, ?, ?, 'PENDING');`,
    [
      `sync_upd_acc_${accountId}_${Date.now()}`,
      accountId,
      JSON.stringify({ id: accountId, name: cleanName, type: params.type, sub_type: params.subType, balance: nextBalance }),
      Date.now(),
    ]
  );

  const updated = await db.get<Account>('SELECT * FROM accounts WHERE id = ?;', [accountId]);
  if (!updated) throw new AccountCoreError('Échec de mise à jour du compte.');
  return updated;
}

/**
 * Suppression définitive d'un compte sous conditions strictes (0 opération, 0 projet, solde = 0, >1 compte).
 */
export async function hardDeleteAccount(
  db: SqlDb,
  userId: string,
  accountId: string
): Promise<void> {
  const cond = await inspectAccountConditions(db, userId, accountId);
  if (!cond.exists) throw new AccountCoreError('Compte introuvable.');
  if (!cond.canArchive) {
    throw new AccountCoreError(cond.reasons.join(' '));
  }
  if (!cond.canHardDelete) {
    throw new AccountCoreError(
      `Suppression définitive refusée : ce compte a ${cond.transactionCount} opération(s) ou échéance(s) liée(s). Utilisez l'archivage pour conserver vos audits.`
    );
  }

  await db.run('DELETE FROM accounts WHERE id = ? AND user_id = ?;', [accountId, userId]);
  await db.run(
    `INSERT INTO sync_queue (mutation_id, table_name, operation, record_id, payload, timestamp, status)
     VALUES (?, 'accounts', 'DELETE', ?, ?, ?, 'PENDING');`,
    [`sync_hdel_acc_${accountId}_${Date.now()}`, accountId, JSON.stringify({ id: accountId }), Date.now()]
  );
}
