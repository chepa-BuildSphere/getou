/**
 * Tests unitaires rappels personnalisés d'épargne — GERETOU
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from '../src/services/db/schema.ts';
import { validateSavingsReminder } from '../src/services/savings/savingsReminderCore.ts';
import {
  saveSavingsReminder,
  listSavingsReminders,
  advanceSavingsReminder,
  syncDueSavingsReminderAlerts,
  deleteSavingsReminder,
} from '../src/services/savings/savingsReminderRepo.ts';

let db, seq;
const adapter = () => ({
  all: async (sql, params = []) => db.prepare(sql).all(...params),
  get: async (sql, params = []) => db.prepare(sql).get(...params) ?? null,
  run: async (sql, params = []) => {
    db.prepare(sql).run(...params);
  },
});
const newId = () => `s${++seq}`;

beforeEach(() => {
  seq = 0;
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  db.exec(`
    INSERT INTO users (id, email, pin_hash) VALUES ('u1', 'a@b.c', 'h');
    INSERT INTO accounts (id, user_id, name, type, sub_type, balance) VALUES ('acc_v', 'u1', 'Coffre Wave', 'WAVE', 'VAULT', 0);
    INSERT INTO projects (id, user_id, title, target_amount, account_vault_id) VALUES ('p1', 'u1', 'Terrain', 500000, 'acc_v');
  `);
});

test('validation stricte et création + récurrence + alerte due', async () => {
  assert.match(
    validateSavingsReminder({
      userId: 'u1',
      title: 'A',
      amount: 1000,
      remindDate: '2026-12-10',
      remindTime: '09:00',
      recurrence: 'NONE',
    }),
    /titre/
  );

  const a = adapter();
  const id = await saveSavingsReminder(
    a,
    {
      userId: 'u1',
      title: 'Versement Terrain',
      amount: 25000,
      message: 'Mettre 25 000 F dès réception du salaire',
      projectId: 'p1',
      accountId: 'acc_v',
      remindDate: '2026-12-05',
      remindTime: '09:00',
      recurrence: 'MONTHLY',
    },
    newId
  );

  const items = await listSavingsReminders(a, 'u1');
  assert.equal(items.length, 1);
  assert.equal(items[0].project_title, 'Terrain');
  assert.equal(items[0].message, 'Mettre 25 000 F dès réception du salaire');

  // Synchronisation d'alerte à échéance
  const created = await syncDueSavingsReminderAlerts(a, 'u1', newId, new Date('2026-12-05T10:00:00'));
  assert.equal(created, 1);
  const createdAgain = await syncDueSavingsReminderAlerts(a, 'u1', newId, new Date('2026-12-05T10:05:00'));
  assert.equal(createdAgain, 0);

  // Avancement mensuel
  const next = await advanceSavingsReminder(a, 'u1', id, new Date('2026-12-05T10:05:00'));
  assert.equal(next.remind_date, '2027-01-05');
  assert.equal(next.is_active, 1);

  await deleteSavingsReminder(a, 'u1', id);
  assert.equal((await listSavingsReminders(a, 'u1')).length, 0);
});
