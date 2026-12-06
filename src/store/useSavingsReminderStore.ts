/**
 * Zustand Store des Rappels d'Épargne personnalisés — GERETOU
 */

import { create } from 'zustand';
import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getDatabase, withTransaction } from '../services/db/database';
import type { SavingsReminder } from '../types/database';
import type { SavingsReminderInput } from '../services/savings/savingsReminderCore';
import {
  listSavingsReminders,
  getSavingsReminder,
  saveSavingsReminder,
  toggleSavingsReminder,
  deleteSavingsReminder,
  advanceSavingsReminder,
  setSavingsReminderNotificationId,
  syncDueSavingsReminderAlerts,
} from '../services/savings/savingsReminderRepo';
import {
  scheduleSavingsReminderNotification,
  cancelSavingsReminderNotification,
} from '../services/savings/savingsNotifications';

const newId = () => Crypto.randomUUID();

function adapt(db: SQLiteDatabase) {
  return {
    all: <T,>(sql: string, p: unknown[] = []) => db.getAllAsync<T>(sql, p as never[]),
    get: <T,>(sql: string, p: unknown[] = []) => db.getFirstAsync<T>(sql, p as never[]),
    run: async (sql: string, p: unknown[] = []) => {
      await db.runAsync(sql, p as never[]);
    },
  };
}

interface SavingsReminderState {
  reminders: SavingsReminder[];
  isLoading: boolean;

  refresh: (userId: string) => Promise<void>;
  save: (input: SavingsReminderInput, editingId?: string) => Promise<string | null>;
  toggle: (userId: string, id: string, active: boolean) => Promise<string | null>;
  remove: (userId: string, id: string) => Promise<string | null>;
  markPaidAndAdvance: (userId: string, id: string) => Promise<void>;
  rescheduleAll: (userId: string) => Promise<void>;
}

export const useSavingsReminderStore = create<SavingsReminderState>((set, get) => ({
  reminders: [],
  isLoading: false,

  refresh: async (userId) => {
    set({ isLoading: true });
    try {
      const db = adapt(await getDatabase());
      await syncDueSavingsReminderAlerts(db, userId, newId);
      const reminders = await listSavingsReminders(db, userId);
      set({ reminders, isLoading: false });
    } catch (e) {
      console.error('[GERETOU] Erreur rappels épargne:', e);
      set({ isLoading: false });
    }
  },

  save: async (input, editingId) => {
    try {
      const prev = editingId ? get().reminders.find((r) => r.id === editingId) : undefined;
      await cancelSavingsReminderNotification(prev?.notification_id);

      const id = await withTransaction(async (rawDb) => {
        return saveSavingsReminder(adapt(rawDb), input, newId, editingId);
      });

      const db = adapt(await getDatabase());
      const saved = await getSavingsReminder(db, input.userId, id);
      if (saved && saved.is_active) {
        const notifId = await scheduleSavingsReminderNotification(saved);
        await setSavingsReminderNotificationId(db, id, notifId);
      } else {
        await setSavingsReminderNotificationId(db, id, null);
      }

      await get().refresh(input.userId);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  },

  toggle: async (userId, id, active) => {
    try {
      const prev = get().reminders.find((r) => r.id === id);
      await cancelSavingsReminderNotification(prev?.notification_id);
      const db = adapt(await getDatabase());
      await toggleSavingsReminder(db, userId, id, active);
      if (active) {
        const updated = await getSavingsReminder(db, userId, id);
        if (updated) {
          const notifId = await scheduleSavingsReminderNotification(updated);
          await setSavingsReminderNotificationId(db, id, notifId);
        }
      } else {
        await setSavingsReminderNotificationId(db, id, null);
      }
      await get().refresh(userId);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  },

  remove: async (userId, id) => {
    try {
      const prev = get().reminders.find((r) => r.id === id);
      await cancelSavingsReminderNotification(prev?.notification_id);
      const db = adapt(await getDatabase());
      await deleteSavingsReminder(db, userId, id);
      await get().refresh(userId);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  },

  markPaidAndAdvance: async (userId, id) => {
    try {
      const prev = get().reminders.find((r) => r.id === id);
      await cancelSavingsReminderNotification(prev?.notification_id);
      const db = adapt(await getDatabase());
      const next = await advanceSavingsReminder(db, userId, id);
      if (next && next.is_active) {
        const notifId = await scheduleSavingsReminderNotification(next);
        await setSavingsReminderNotificationId(db, next.id, notifId);
      } else {
        await setSavingsReminderNotificationId(db, id, null);
      }
      await get().refresh(userId);
    } catch (e) {
      console.error('[GERETOU] Erreur avancement rappel épargne:', e);
    }
  },

  rescheduleAll: async (userId) => {
    try {
      const db = adapt(await getDatabase());
      const items = await listSavingsReminders(db, userId);
      for (const r of items) {
        await cancelSavingsReminderNotification(r.notification_id);
        if (r.is_active) {
          const notifId = await scheduleSavingsReminderNotification(r);
          await setSavingsReminderNotificationId(db, r.id, notifId);
        }
      }
    } catch (e) {
      console.error('[GERETOU] Erreur reprogrammation rappels épargne:', e);
    }
  },
}));
