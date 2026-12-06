/**
 * Logique pure des transactions, catégories et logs d'audit — GERETOU
 * Module pur (SqlDb) exécutable sous Expo et sous Node (node:sqlite).
 *
 * Règle métier :
 * - Une opération enregistrée peut être MODIFIÉE avec journalisation complète (audit_log),
 *   mais jamais supprimée depuis l'interface courante.
 */

import type {
  Account,
  AuditLogItem,
  Category,
  CategoryType,
  IncomeProvenance,
  Transaction,
  TransactionNature,
  TransactionType,
  TransactionUrgency,
} from '../../types/database.ts';

export interface SqlDb {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<void>;
}

export class TransactionCoreError extends Error {}

export interface TransactionFilter {
  type?: TransactionType | 'ALL';
  accountId?: string | null;
  categoryId?: string | null;
  startDate?: string | null; // YYYY-MM-DD
  endDate?: string | null;   // YYYY-MM-DD
  search?: string | null;
  limit?: number;
  offset?: number;
}

export interface UpdateTransactionParams {
  userId: string;
  txId: string;
  amount: number;
  accountId: string;
  destinationAccountId?: string | null;
  categoryId?: string | null;
  nature?: TransactionNature;
  urgency?: TransactionUrgency;
  provenance?: IncomeProvenance | 'DEBT_IN' | 'DEBT_OUT' | null;
  date: string;
  notes?: string | null;
  reason?: string | null;
}

export interface AuditLogWithTx extends AuditLogItem {
  tx_type?: TransactionType | null;
  tx_amount?: number | null;
  tx_notes?: string | null;
  tx_date?: string | null;
}

/** Liste les catégories actives (non supprimées). */
export async function listCategories(db: SqlDb, type?: 'EXPENSE' | 'INCOME'): Promise<Category[]> {
  if (type) {
    return db.all<Category>(
      `SELECT * FROM categories
       WHERE COALESCE(is_deleted, 0) = 0
         AND (type = ? OR type = 'BOTH')
       ORDER BY is_default DESC, name ASC;`,
      [type]
    );
  }
  return db.all<Category>(
    `SELECT * FROM categories
     WHERE COALESCE(is_deleted, 0) = 0
     ORDER BY is_default DESC, name ASC;`
  );
}

/** Crée une catégorie personnalisée. */
export async function createCategory(
  db: SqlDb,
  params: { name: string; icon: string; color: string; type: CategoryType },
  idSuffix: string = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
): Promise<Category> {
  const cleanName = params.name.trim();
  if (cleanName.length < 2) {
    throw new TransactionCoreError('Le nom de la catégorie doit contenir au moins 2 caractères.');
  }

  const duplicate = await db.get<Category>(
    `SELECT * FROM categories
     WHERE COALESCE(is_deleted, 0) = 0
       AND LOWER(name) = LOWER(?)
       AND (type = ? OR type = 'BOTH' OR ? = 'BOTH')
     LIMIT 1;`,
    [cleanName, params.type, params.type]
  );
  if (duplicate) {
    throw new TransactionCoreError('Une catégorie portant ce nom existe déjà.');
  }

  const id = `cat_custom_${idSuffix}`;
  await db.run(
    `INSERT INTO categories (id, name, icon, color, type, is_default, is_deleted)
     VALUES (?, ?, ?, ?, ?, 0, 0);`,
    [id, cleanName, params.icon || 'tag', params.color || '#0B4F3A', params.type]
  );

  const created = await db.get<Category>('SELECT * FROM categories WHERE id = ?;', [id]);
  if (!created) throw new TransactionCoreError('Échec de la création de catégorie.');
  return created;
}

/** Modifie le nom, l'icône ou la couleur d'une catégorie. */
export async function updateCategory(
  db: SqlDb,
  categoryId: string,
  params: { name: string; icon: string; color: string }
): Promise<Category> {
  const existing = await db.get<Category>(
    'SELECT * FROM categories WHERE id = ? AND COALESCE(is_deleted, 0) = 0;',
    [categoryId]
  );
  if (!existing) throw new TransactionCoreError('Catégorie introuvable.');

  const cleanName = params.name.trim();
  if (cleanName.length < 2) {
    throw new TransactionCoreError('Le nom de la catégorie doit contenir au moins 2 caractères.');
  }

  const duplicate = await db.get<Category>(
    `SELECT id FROM categories
     WHERE id != ?
       AND COALESCE(is_deleted, 0) = 0
       AND LOWER(name) = LOWER(?)
       AND (type = ? OR type = 'BOTH' OR ? = 'BOTH')
     LIMIT 1;`,
    [categoryId, cleanName, existing.type, existing.type]
  );
  if (duplicate) {
    throw new TransactionCoreError('Une autre catégorie porte déjà ce nom.');
  }

  await db.run(
    `UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?;`,
    [cleanName, params.icon || existing.icon, params.color || existing.color, categoryId]
  );

  const updated = await db.get<Category>('SELECT * FROM categories WHERE id = ?;', [categoryId]);
  if (!updated) throw new TransactionCoreError('Échec de la mise à jour de la catégorie.');
  return updated;
}

/**
 * Supprime (archivage logique is_deleted = 1) une catégorie.
 * L'historique des transactions passées conserve le libellé d'origine sans erreur.
 * Empêche la suppression de la toute dernière catégorie disponible pour ce type.
 */
export async function deleteCategory(db: SqlDb, categoryId: string): Promise<void> {
  const existing = await db.get<Category>(
    'SELECT * FROM categories WHERE id = ? AND COALESCE(is_deleted, 0) = 0;',
    [categoryId]
  );
  if (!existing) throw new TransactionCoreError('Catégorie introuvable.');

  const checkType = existing.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
  const remaining = await db.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM categories
     WHERE id != ?
       AND COALESCE(is_deleted, 0) = 0
       AND (type = ? OR type = 'BOTH');`,
    [categoryId, checkType]
  );
  if ((remaining?.n ?? 0) < 1) {
    throw new TransactionCoreError('Vous devez conserver au moins une catégorie active.');
  }

  await db.run('UPDATE categories SET is_deleted = 1 WHERE id = ?;', [categoryId]);
}

/** Liste les opérations filtrées avec jointures catégorie et comptes. */
export async function listTransactions(
  db: SqlDb,
  userId: string,
  filter: TransactionFilter = {}
): Promise<Transaction[]> {
  const clauses: string[] = ['t.user_id = ?', 't.is_deleted = 0'];
  const params: unknown[] = [userId];

  if (filter.type && filter.type !== 'ALL') {
    clauses.push('t.type = ?');
    params.push(filter.type);
  }
  if (filter.accountId) {
    clauses.push('(t.account_id = ? OR t.destination_account_id = ?)');
    params.push(filter.accountId, filter.accountId);
  }
  if (filter.categoryId) {
    clauses.push('t.category_id = ?');
    params.push(filter.categoryId);
  }
  if (filter.startDate) {
    clauses.push('date(t.date) >= date(?)');
    params.push(filter.startDate);
  }
  if (filter.endDate) {
    clauses.push('date(t.date) <= date(?)');
    params.push(filter.endDate);
  }
  if (filter.search && filter.search.trim()) {
    const pattern = `%${filter.search.trim().toLowerCase()}%`;
    clauses.push(
      "(LOWER(COALESCE(t.notes, '')) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ? OR LOWER(COALESCE(a.name, '')) LIKE ?)"
    );
    params.push(pattern, pattern, pattern);
  }

  const limit = filter.limit ?? 500;
  const offset = filter.offset ?? 0;
  params.push(limit, offset);

  return db.all<Transaction>(
    `SELECT t.*,
            c.icon AS category_icon,
            c.name AS category_name,
            c.color AS category_color,
            a.name AS account_name,
            a.type AS account_type,
            da.name AS destination_account_name,
            da.type AS destination_account_type
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN accounts da ON da.id = t.destination_account_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY t.date DESC, t.created_at DESC
     LIMIT ? OFFSET ?;`,
    params
  );
}

/** Récupère le détail complet d'une opération. */
export async function getTransactionById(
  db: SqlDb,
  userId: string,
  txId: string
): Promise<Transaction | null> {
  return db.get<Transaction>(
    `SELECT t.*,
            c.icon AS category_icon,
            c.name AS category_name,
            c.color AS category_color,
            a.name AS account_name,
            a.type AS account_type,
            da.name AS destination_account_name,
            da.type AS destination_account_type
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN accounts da ON da.id = t.destination_account_id
     WHERE t.id = ? AND t.user_id = ? AND t.is_deleted = 0;`,
    [txId, userId]
  );
}

/** Modifie une opération existante avec réconciliation exacte des soldes et audit_log détaillé. */
export async function updateTransaction(
  db: SqlDb,
  params: UpdateTransactionParams,
  now: string = new Date().toISOString()
): Promise<Transaction> {
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new TransactionCoreError('Le montant doit être supérieur à 0 FCFA.');
  }

  const newAmount = Math.round(params.amount);
  const oldTx = await getTransactionById(db, params.userId, params.txId);
  if (!oldTx) {
    throw new TransactionCoreError('Opération introuvable.');
  }

  const targetAccount = await db.get<Account>(
    'SELECT * FROM accounts WHERE id = ? AND user_id = ? AND is_archived = 0;',
    [params.accountId, params.userId]
  );
  if (!targetAccount) {
    throw new TransactionCoreError('Compte sélectionné introuvable ou archivé.');
  }

  let targetDestAccount: Account | null = null;
  if (oldTx.type === 'TRANSFER') {
    const destId = params.destinationAccountId ?? oldTx.destination_account_id ?? null;
    if (!destId || destId === params.accountId) {
      throw new TransactionCoreError('Les comptes source et destination du virement doivent être différents.');
    }
    targetDestAccount = await db.get<Account>(
      'SELECT * FROM accounts WHERE id = ? AND user_id = ? AND is_archived = 0;',
      [destId, params.userId]
    );
    if (!targetDestAccount) {
      throw new TransactionCoreError('Compte destinataire introuvable ou archivé.');
    }
  }

  // 1. Annuler l'impact comptable de l'ancienne transaction puis appliquer la nouvelle
  if (oldTx.type === 'EXPENSE') {
    await db.run('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
      oldTx.amount,
      now,
      oldTx.account_id,
    ]);
    await db.run('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
      newAmount,
      now,
      params.accountId,
    ]);
  } else if (oldTx.type === 'INCOME') {
    await db.run('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
      oldTx.amount,
      now,
      oldTx.account_id,
    ]);
    await db.run('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
      newAmount,
      now,
      params.accountId,
    ]);
  } else if (oldTx.type === 'TRANSFER') {
    await db.run('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
      oldTx.amount,
      now,
      oldTx.account_id,
    ]);
    if (oldTx.destination_account_id) {
      await db.run('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
        oldTx.amount,
        now,
        oldTx.destination_account_id,
      ]);
    }
    await db.run('UPDATE accounts SET balance = balance - ?, updated_at = ? WHERE id = ?;', [
      newAmount,
      now,
      params.accountId,
    ]);
    await db.run('UPDATE accounts SET balance = balance + ?, updated_at = ? WHERE id = ?;', [
      newAmount,
      now,
      targetDestAccount!.id,
    ]);
  }

  const nextCategoryId = params.categoryId !== undefined ? params.categoryId : oldTx.category_id ?? null;
  const nextNature = params.nature ?? oldTx.nature;
  const nextUrgency = params.urgency ?? oldTx.urgency;
  const nextProvenance = params.provenance !== undefined ? params.provenance : oldTx.provenance ?? null;
  const nextNotes = params.notes !== undefined ? (params.notes?.trim() || null) : oldTx.notes ?? null;
  const nextDestId = oldTx.type === 'TRANSFER' ? targetDestAccount!.id : null;

  await db.run(
    `UPDATE transactions
     SET amount = ?,
         account_id = ?,
         destination_account_id = ?,
         category_id = ?,
         nature = ?,
         urgency = ?,
         provenance = ?,
         date = ?,
         notes = ?,
         updated_at = ?
     WHERE id = ? AND user_id = ?;`,
    [
      newAmount,
      params.accountId,
      nextDestId,
      nextCategoryId,
      nextNature,
      nextUrgency,
      nextProvenance,
      params.date,
      nextNotes,
      now,
      params.txId,
      params.userId,
    ]
  );

  const newCat = nextCategoryId
    ? await db.get<Category>('SELECT * FROM categories WHERE id = ?;', [nextCategoryId])
    : null;

  const oldSnapshot = {
    amount: oldTx.amount,
    account_id: oldTx.account_id,
    account_name: oldTx.account_name ?? null,
    destination_account_id: oldTx.destination_account_id ?? null,
    destination_account_name: oldTx.destination_account_name ?? null,
    category_id: oldTx.category_id ?? null,
    category_name: oldTx.category_name ?? null,
    date: oldTx.date,
    notes: oldTx.notes ?? null,
    nature: oldTx.nature,
    urgency: oldTx.urgency,
    provenance: oldTx.provenance ?? null,
  };

  const newSnapshot = {
    amount: newAmount,
    account_id: params.accountId,
    account_name: targetAccount.name,
    destination_account_id: nextDestId,
    destination_account_name: targetDestAccount?.name ?? null,
    category_id: nextCategoryId,
    category_name: newCat?.name ?? null,
    date: params.date,
    notes: nextNotes,
    nature: nextNature,
    urgency: nextUrgency,
    provenance: nextProvenance,
  };

  await db.run(
    `INSERT INTO audit_log (transaction_id, action, old_data, new_data, reason, modified_at)
     VALUES (?, 'UPDATE', ?, ?, ?, ?);`,
    [
      params.txId,
      JSON.stringify(oldSnapshot),
      JSON.stringify(newSnapshot),
      params.reason?.trim() || 'Modification manuelle',
      now,
    ]
  );

  await db.run(
    `INSERT INTO sync_queue (mutation_id, table_name, operation, record_id, payload, timestamp, status)
     VALUES (?, 'transactions', 'UPDATE', ?, ?, ?, 'PENDING');`,
    [
      `sync_upd_${params.txId}_${Date.now()}`,
      params.txId,
      JSON.stringify(newSnapshot),
      Date.now(),
    ]
  );

  const updated = await getTransactionById(db, params.userId, params.txId);
  if (!updated) throw new TransactionCoreError('Erreur lors du rechargement de la transaction.');
  return updated;
}

/** Logs d'audit d'une opération précise (ordre antéchronologique). */
export async function listAuditLogsForTransaction(
  db: SqlDb,
  txId: string
): Promise<AuditLogItem[]> {
  return db.all<AuditLogItem>(
    `SELECT * FROM audit_log
     WHERE transaction_id = ?
     ORDER BY modified_at DESC, id DESC;`,
    [txId]
  );
}

/** Tous les logs d'audit des opérations de l'utilisateur. */
export async function listAllAuditLogs(
  db: SqlDb,
  userId: string,
  limit: number = 200
): Promise<AuditLogWithTx[]> {
  return db.all<AuditLogWithTx>(
    `SELECT l.*,
            t.type AS tx_type,
            t.amount AS tx_amount,
            t.notes AS tx_notes,
            t.date AS tx_date
     FROM audit_log l
     INNER JOIN transactions t ON t.id = l.transaction_id
     WHERE t.user_id = ?
     ORDER BY l.modified_at DESC, l.id DESC
     LIMIT ?;`,
    [userId, limit]
  );
}
