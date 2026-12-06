/**
 * Tests unitaires transactionCore — catégories CRUD, modification d'opérations avec logs d'audit et filtrage.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL, INITIAL_CATEGORIES } from '../src/services/db/schema.ts';
import {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listTransactions,
  updateTransaction,
  listAuditLogsForTransaction,
  listAllAuditLogs,
  TransactionCoreError,
} from '../src/services/transaction/transactionCore.ts';

let db;
const adapter = () => ({
  all: async (sql, params = []) => db.prepare(sql).all(...params),
  get: async (sql, params = []) => db.prepare(sql).get(...params) ?? null,
  run: async (sql, params = []) => {
    db.prepare(sql).run(...params);
  },
});

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  for (const c of INITIAL_CATEGORIES) {
    db.prepare(
      'INSERT INTO categories (id, name, icon, color, type, is_default, is_deleted) VALUES (?, ?, ?, ?, ?, ?, 0);'
    ).run(c.id, c.name, c.icon, c.color, c.type, c.is_default);
  }
  db.exec(`
    INSERT INTO users (id, email, pin_hash) VALUES ('u1', 'a@b.c', 'h');
    INSERT INTO accounts (id, user_id, name, type, sub_type, balance) VALUES ('acc_wave', 'u1', 'Wave', 'WAVE', 'MAIN', 100000);
    INSERT INTO accounts (id, user_id, name, type, sub_type, balance) VALUES ('acc_bara', 'u1', 'Caisse Bara', 'CASH', 'MAIN', 25000);
  `);
});

test('catégories : ajout, modification et suppression logique sur revenus et dépenses', async () => {
  const a = adapter();
  const incBefore = await listCategories(a, 'INCOME');
  assert.ok(incBefore.some((c) => c.id === 'cat_mission'));

  const created = await createCategory(a, { name: 'Prime Intervention', icon: 'wrench', color: '#0284C7', type: 'INCOME' }, 'test1');
  assert.equal(created.name, 'Prime Intervention');

  const updated = await updateCategory(a, created.id, { name: 'Prime Bara', icon: 'briefcase', color: '#059669' });
  assert.equal(updated.name, 'Prime Bara');
  assert.equal(updated.icon, 'briefcase');

  // Doublon refusé
  await assert.rejects(
    createCategory(a, { name: 'prime bara', icon: 'tag', color: '#000000', type: 'INCOME' }, 'test2'),
    TransactionCoreError
  );

  // Suppression logique
  await deleteCategory(a, created.id);
  const incAfter = await listCategories(a, 'INCOME');
  assert.ok(!incAfter.some((c) => c.id === created.id));
});

test('modification d’une dépense : réconcilie les soldes des comptes et trace le log avant/après', async () => {
  const a = adapter();
  // Dépense initiale de 10 000 F sur Wave (100 000 -> 90 000)
  db.prepare(
    `INSERT INTO transactions (id, user_id, amount, account_id, category_id, type, nature, urgency, date, notes)
     VALUES ('tx1', 'u1', 10000, 'acc_wave', 'cat_transp', 'EXPENSE', 'REGULAR', 'NORMAL', '2026-12-01T10:00:00.000Z', 'Carburant');`
  ).run();
  db.prepare('UPDATE accounts SET balance = 90000 WHERE id = ?;').run('acc_wave');

  // Modification : passe à 15 000 F sur Caisse Bara, nouvelle catégorie & date
  const updated = await updateTransaction(a, {
    userId: 'u1',
    txId: 'tx1',
    amount: 15000,
    accountId: 'acc_bara',
    categoryId: 'cat_mission',
    date: '2026-12-02T14:00:00.000Z',
    notes: 'Carburant intervention Yopougon',
    reason: 'Erreur de caisse et montant',
  });

  assert.equal(updated.amount, 15000);
  assert.equal(updated.account_id, 'acc_bara');
  assert.equal(updated.category_id, 'cat_mission');

  // Wave est recrédité à 100 000, Caisse Bara passe de 25 000 à 10 000
  const wave = db.prepare('SELECT balance FROM accounts WHERE id = ?').get('acc_wave');
  const bara = db.prepare('SELECT balance FROM accounts WHERE id = ?').get('acc_bara');
  assert.equal(wave.balance, 100000);
  assert.equal(bara.balance, 10000);

  // Vérification du log d'audit
  const logs = await listAuditLogsForTransaction(a, 'tx1');
  assert.equal(logs.length, 1);
  assert.equal(logs[0].action, 'UPDATE');
  assert.equal(logs[0].reason, 'Erreur de caisse et montant');
  const oldData = JSON.parse(logs[0].old_data);
  const newData = JSON.parse(logs[0].new_data);
  assert.equal(oldData.amount, 10000);
  assert.equal(oldData.account_name, 'Wave');
  assert.equal(newData.amount, 15000);
  assert.equal(newData.account_name, 'Caisse Bara');

  const allLogs = await listAllAuditLogs(a, 'u1');
  assert.equal(allLogs.length, 1);
});

test('modification d’une entrée et d’un virement : soldes exacts et filtrage des opérations', async () => {
  const a = adapter();
  db.prepare(
    `INSERT INTO transactions (id, user_id, amount, account_id, category_id, type, provenance, date, notes)
     VALUES ('tx_inc', 'u1', 20000, 'acc_bara', 'cat_mission', 'INCOME', 'MISSION', '2026-12-01T08:00:00.000Z', 'Frais terrain');`
  ).run();
  db.prepare('UPDATE accounts SET balance = 45000 WHERE id = ?;').run('acc_bara');

  await updateTransaction(a, {
    userId: 'u1',
    txId: 'tx_inc',
    amount: 30000,
    accountId: 'acc_bara',
    categoryId: 'cat_mission',
    provenance: 'MISSION',
    date: '2026-12-03T09:00:00.000Z',
    notes: 'Frais terrain + péage',
  });
  assert.equal(db.prepare('SELECT balance FROM accounts WHERE id = ?').get('acc_bara').balance, 55000);

  const filtered = await listTransactions(a, 'u1', {
    startDate: '2026-12-02',
    endDate: '2026-12-05',
    accountId: 'acc_bara',
    search: 'péage',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'tx_inc');
});
