/**
 * Persistance SQLite des rappels personnalisés d'épargne — GERETOU
 * Module pur (SqlDb) exécutable sous Expo et sous Node.
 */

import type { SavingsReminder } from '../../types/database.ts';
import {
  nextSavingsReminderDate,
  savingsReminderTimestamp,
  validateSavingsReminder,
} from './savingsReminderCore.ts';
import type { SavingsReminderInput } from './savingsReminderCore.ts';

export interface SqlDb {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<void>;
}

export class SavingsReminderError extends Error {}

export async function listSavingsReminders(
  db: SqlDb,
  userId: string
): Promise<SavingsReminder[]> {
  return db.all<SavingsReminder>(
    `SELECT sr.*,
            p.title AS project_title,
            a.name AS account_name
     FROM savings_reminders sr
     LEFT JOIN projects p ON p.id = sr.project_id
     LEFT JOIN accounts a ON a.id = sr.account_id
     WHERE sr.user_id = ?
     ORDER BY sr.is_active DESC, sr.remind_date ASC, sr.remind_time ASC;`,
    [userId]
  );
}

export async function getSavingsReminder(
  db: SqlDb,
  userId: string,
  id: string
): Promise<SavingsReminder | null> {
  return db.get<SavingsReminder>(
    `SELECT sr.*,
            p.title AS project_title,
            a.name AS account_name
     FROM savings_reminders sr
     LEFT JOIN projects p ON p.id = sr.project_id
     LEFT JOIN accounts a ON a.id = sr.account_id
     WHERE sr.id = ? AND sr.user_id = ?;`,
    [id, userId]
  );
}

export async function saveSavingsReminder(
  db: SqlDb,
  input: SavingsReminderInput,
  newId: () => string,
  editingId?: string
): Promise<string> {
  const err = validateSavingsReminder(input);
  if (err) throw new SavingsReminderError(err);

  const now = new Date().toISOString();
  const isActive = input.isActive === false ? 0 : 1;
  const amount = Math.round(input.amount);
  const title = input.title.trim();
  const message = input.message?.trim() || null;

  if (editingId) {
    await db.run(
      `UPDATE savings_reminders
       SET title = ?, amount = ?, message = ?, project_id = ?, account_id = ?,
           remind_date = ?, remind_time = ?, recurrence = ?, is_active = ?, updated_at = ?
       WHERE id = ? AND user_id = ?;`,
      [
        title,
        amount,
        message,
        input.projectId ?? null,
        input.accountId ?? null,
        input.remindDate,
        input.remindTime,
        input.recurrence,
        isActive,
        now,
        editingId,
        input.userId,
      ]
    );
    return editingId;
  }

  const id = `sr_${newId()}`;
  await db.run(
    `INSERT INTO savings_reminders (
       id, user_id, title, amount, message, project_id, account_id,
       remind_date, remind_time, recurrence, is_active, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      id,
      input.userId,
      title,
      amount,
      message,
      input.projectId ?? null,
      input.accountId ?? null,
      input.remindDate,
      input.remindTime,
      input.recurrence,
      isActive,
      now,
      now,
    ]
  );
  return id;
}

export async function toggleSavingsReminder(
  db: SqlDb,
  userId: string,
  id: string,
  isActive: boolean
): Promise<void> {
  await db.run(
    `UPDATE savings_reminders SET is_active = ?, updated_at = ? WHERE id = ? AND user_id = ?;`,
    [isActive ? 1 : 0, new Date().toISOString(), id, userId]
  );
}

export async function setSavingsReminderNotificationId(
  db: SqlDb,
  id: string,
  notificationId: string | null
): Promise<void> {
  await db.run('UPDATE savings_reminders SET notification_id = ? WHERE id = ?;', [
    notificationId,
    id,
  ]);
}

export async function deleteSavingsReminder(
  db: SqlDb,
  userId: string,
  id: string
): Promise<void> {
  await db.run('DELETE FROM savings_reminders WHERE id = ? AND user_id = ?;', [id, userId]);
}

/**
 * Avance un rappel récurrent à sa prochaine occurrence (ou le désactive si ponctuel)
 * après déclenchement ou versement effectué.
 */
export async function advanceSavingsReminder(
  db: SqlDb,
  userId: string,
  id: string,
  now: Date = new Date()
): Promise<SavingsReminder | null> {
  const existing = await getSavingsReminder(db, userId, id);
  if (!existing) return null;

  const next = nextSavingsReminderDate(existing.remind_date, existing.recurrence);
  const nowIso = now.toISOString();
  if (next) {
    await db.run(
      `UPDATE savings_reminders SET remind_date = ?, last_triggered_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?;`,
      [next, nowIso, nowIso, id, userId]
    );
  } else {
    await db.run(
      `UPDATE savings_reminders SET is_active = 0, last_triggered_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?;`,
      [nowIso, nowIso, id, userId]
    );
  }
  return getSavingsReminder(db, userId, id);
}

/**
 * Synchronise dans la table `alerts` les rappels d'épargne dont l'heure est arrivée.
 */
export async function syncDueSavingsReminderAlerts(
  db: SqlDb,
  userId: string,
  newId: () => string,
  now: Date = new Date()
): Promise<number> {
  const reminders = await db.all<SavingsReminder>(
    `SELECT sr.*, p.title AS project_title, a.name AS account_name
     FROM savings_reminders sr
     LEFT JOIN projects p ON p.id = sr.project_id
     LEFT JOIN accounts a ON a.id = sr.account_id
     WHERE sr.user_id = ? AND sr.is_active = 1;`,
    [userId]
  );

  let created = 0;
  for (const r of reminders) {
    const due = savingsReminderTimestamp(r.remind_date, r.remind_time);
    if (due.getTime() > now.getTime()) continue;

    const dedupeKey = `savings_reminder:${r.id}:${r.remind_date}:${r.remind_time}`;
    const existing = await db.get<{ id: string }>(
      'SELECT id FROM alerts WHERE dedupe_key = ?;',
      [dedupeKey]
    );
    if (!existing) {
      const amountFmt = `${Math.round(r.amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
      const parts: string[] = [`Objectif : ${amountFmt}`];
      if (r.project_title) parts.push(`Projet : ${r.project_title}`);
      if (r.account_name) parts.push(`Coffre : ${r.account_name}`);
      if (r.message) parts.push(r.message);

      await db.run(
        `INSERT INTO alerts (id, user_id, kind, level, title, body, ref_id, dedupe_key, meta, created_at)
         VALUES (?, ?, 'INFO', 'WARNING', ?, ?, ?, ?, ?, ?);`,
        [
          `al_${newId()}`,
          userId,
          `Rappel épargne : ${r.title}`,
          parts.join(' · '),
          r.id,
          dedupeKey,
          JSON.stringify({ kind: 'SAVINGS_REMINDER', reminderId: r.id, projectId: r.project_id }),
          due.toISOString(),
        ]
      );
      created++;
    }
  }
  return created;
}
