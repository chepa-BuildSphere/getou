/**
 * Logique pure des rappels personnalisés d'épargne — GERETOU
 * Module pur (testable sous Node).
 */

import type { SavingsReminderRecurrence } from '../../types/database.ts';
import { addDays, addMonths, parseDay } from '../agenda/deadlineCore.ts';

export const SAVINGS_RECURRENCE_LABELS: Record<SavingsReminderRecurrence, string> = {
  NONE: 'Une seule fois',
  DAILY: 'Chaque jour',
  WEEKLY: 'Chaque semaine',
  MONTHLY: 'Chaque mois',
};

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface SavingsReminderInput {
  userId: string;
  title: string;
  amount: number;
  message?: string | null;
  projectId?: string | null;
  accountId?: string | null;
  remindDate: string;
  remindTime: string;
  recurrence: SavingsReminderRecurrence;
  isActive?: boolean;
}

export function validateSavingsReminder(input: SavingsReminderInput): string | null {
  if (input.title.trim().length < 2) {
    return "Donnez un titre à votre rappel d'épargne.";
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return 'Saisissez un montant à épargner supérieur à 0 FCFA.';
  }
  if (!DAY_RE.test(input.remindDate) || Number.isNaN(parseDay(input.remindDate).getTime())) {
    return 'Date de rappel invalide.';
  }
  if (!TIME_RE.test(input.remindTime)) {
    return 'Heure invalide (format HH:MM).';
  }
  return null;
}

export function savingsReminderTimestamp(day: string, time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const d = parseDay(day);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

export function nextSavingsReminderDate(
  day: string,
  recurrence: SavingsReminderRecurrence
): string | null {
  switch (recurrence) {
    case 'DAILY':
      return addDays(day, 1);
    case 'WEEKLY':
      return addDays(day, 7);
    case 'MONTHLY':
      return addMonths(day, 1);
    default:
      return null;
  }
}
