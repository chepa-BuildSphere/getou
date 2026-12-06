/**
 * Tests unitaires accountCore — modification et suppression conditionnelle des comptes.
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from '../src/services/db/schema.ts';
import {
  inspectAccountConditions,
  updateAccountDetails,
  hardDeleteAccount,
  AccountCoreError,
} from '../src/services/account/accountCore.ts';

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
  db.exec(`
    INSERT INTO users (id, email, pin_hash) VALUES ('u1', 'a@b.c', 'h');
    INSERT INTO accounts (id, user_id, name, type, sub_type, balance) VALUES ('acc_1', 'u1', 'Wave', 'WAVE', 'MAIN', 50000);
    INSERT INTO accounts (id, user_id, name, type, sub_type, balance) VALUES ('acc_2', 'u1', 'Caisse Bara', 'CASH', 'MAIN', 0);
  `);
});

test('modification compte : nom/type toujours modifiables, solde bloqué si des opérations existent', async () => {
  const a = adapter();
  // Sans opération : on peut changer le solde et le nom
  const updated = await updateAccountDetails(a, 'u1', 'acc_2', {
    name: 'Enveloppe Interventions',
    type: 'CASH',
    subType: 'MAIN',
    balance: 15000,
  });
  assert.equal(updated.name, 'Enveloppe Interventions');
  assert.equal(updated.balance, 15000);

  // Avec une opération : le solde ne peut plus être modifié directement
  db.prepare(
    `INSERT INTO transactions (id, user_id, amount, account_id, type, date) VALUES ('tx1', 'u1', 5000, 'acc_2', 'EXPENSE', '2026-12-01T10:00:00Z');`
  ).run();
  await assert.rejects(
    updateAccountDetails(a, 'u1', 'acc_2', {
      name: 'Enveloppe Interventions',
      type: 'CASH',
      subType: 'MAIN',
      balance: 99999,
    }),
    (e) => e instanceof AccountCoreError && /Solde verrouillé/.test(e.message)
  );
});

test('suppression conditionnelle : refusée si solde != 0, dernier compte, ou projet actif ; définitive si 0 opération', async () => {
  const a = adapter();

  // acc_1 a solde 50 000 -> bloqué
  const cond1 = await inspectAccountConditions(a, 'u1', 'acc_1');
  assert.equal(cond1.canArchive, false);
  assert.equal(cond1.canHardDelete, false);

  // acc_2 a solde 0 et 0 opération -> suppression définitive autorisée
  const cond2 = await inspectAccountConditions(a, 'u1', 'acc_2');
  assert.equal(cond2.canArchive, true);
  assert.equal(cond2.canHardDelete, true);

  await hardDeleteAccount(a, 'u1', 'acc_2');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM accounts WHERE id = ?').get('acc_2').n, 0);

  // acc_1 est maintenant le dernier compte (même à solde 0, il serait bloqué)
  db.prepare('UPDATE accounts SET balance = 0 WHERE id = ?').run('acc_1');
  const condLast = await inspectAccountConditions(a, 'u1', 'acc_1');
  assert.equal(condLast.canArchive, false);
  assert.match(condLast.reasons[0], /dernier compte/);
});
