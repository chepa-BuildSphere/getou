/**
 * Sélecteur de date universel (Android, iOS, Web) — GERETOU
 * Raccourcis rapides + navigation jour par jour + calendrier mensuel complet.
 */

import React, { useMemo, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet } from 'react-native';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { addDays, parseDay, toDayString } from '../../services/agenda/deadlineCore';
import { colors, radii, spacing, typography } from '../../theme/tokens';

const WEEK_HEADERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function dayToIsoWithCurrentTime(dayStr: string): string {
  const today = toDayString(new Date());
  if (dayStr === today) return new Date().toISOString();
  const [y, m, d] = dayStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0).toISOString();
}

export function isoToDayString(isoOrDay: string | undefined | null): string {
  if (!isoOrDay) return toDayString(new Date());
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDay)) return isoOrDay;
  const parsed = new Date(isoOrDay);
  if (Number.isNaN(parsed.getTime())) return toDayString(new Date());
  return toDayString(parsed);
}

interface DatePickerFieldProps {
  label?: string;
  /** Jour sélectionné au format 'YYYY-MM-DD'. */
  value: string;
  onChange: (day: string) => void;
  /** Si true, empêche de choisir une date future (utile pour achats / dépenses passées si voulu, false par défaut). */
  disableFuture?: boolean;
  /** Si true, masque les raccourcis Aujourd'hui / Hier / Avant-hier pour un rendu ultra-compact. */
  compact?: boolean;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label = "Date de l'opération",
  value,
  onChange,
  disableFuture = false,
  compact = false,
}) => {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const selected = parseDay(value);
  const [cursorYear, setCursorYear] = useState(selected.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(selected.getMonth());

  const today = toDayString(new Date());
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);

  const quick = [
    { label: "Aujourd'hui", day: today },
    { label: 'Hier', day: yesterday },
    { label: 'Avant-hier', day: twoDaysAgo },
  ];

  const openCalendar = () => {
    const d = parseDay(value);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
    setCalendarOpen(true);
  };

  const stepMonth = (delta: number) => {
    const d = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
  };

  const monthCells = useMemo(() => {
    const first = new Date(cursorYear, cursorMonth, 1);
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    const startOffset = (first.getDay() + 6) % 7; // Lundi = 0
    const cells: (string | null)[] = Array(startOffset).fill(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(toDayString(new Date(cursorYear, cursorMonth, day)));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursorYear, cursorMonth]);

  const monthTitle = new Date(cursorYear, cursorMonth, 1).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });

  const formattedValue = selected.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const canStepNext = !disableFuture || value < today;

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      {!compact ? (
        <View style={styles.quickRow}>
          {quick.map((q) => {
            const on = value === q.day;
            return (
              <Pressable
                key={q.label}
                onPress={() => onChange(q.day)}
                accessibilityRole="button"
                style={[styles.quickChip, on && styles.quickChipOn]}
              >
                <Text style={[styles.quickText, on && styles.quickTextOn]}>{q.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => onChange(addDays(value, -1))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Jour précédent"
          style={styles.stepBtn}
        >
          <ChevronLeft size={18} color={colors.text.primary} />
        </Pressable>

        <Pressable
          onPress={openCalendar}
          accessibilityRole="button"
          accessibilityLabel="Choisir une date dans le calendrier"
          style={({ pressed }) => [styles.dateBtn, pressed && { opacity: 0.85 }]}
        >
          <CalendarDays size={16} color={colors.primary.DEFAULT} />
          <Text style={styles.dateText}>{formattedValue}</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            if (canStepNext) onChange(addDays(value, 1));
          }}
          disabled={!canStepNext}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Jour suivant"
          style={[styles.stepBtn, !canStepNext && { opacity: 0.3 }]}
        >
          <ChevronRight size={18} color={colors.text.primary} />
        </Pressable>
      </View>

      <Modal
        visible={calendarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <View style={styles.overlay}>
          <View style={styles.calBox}>
            <View style={styles.calHeader}>
              <Text style={styles.calTitle}>Choisir une date</Text>
              <Pressable onPress={() => setCalendarOpen(false)} hitSlop={8}>
                <X size={20} color={colors.text.primary} />
              </Pressable>
            </View>

            <View style={styles.monthBar}>
              <Pressable onPress={() => stepMonth(-1)} style={styles.monthNavBtn}>
                <ChevronLeft size={18} color={colors.text.primary} />
              </Pressable>
              <Text style={styles.monthLabel}>
                {monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}
              </Text>
              <Pressable onPress={() => stepMonth(1)} style={styles.monthNavBtn}>
                <ChevronRight size={18} color={colors.text.primary} />
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {WEEK_HEADERS.map((w, i) => (
                <Text key={i} style={styles.weekText}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.daysGrid}>
              {monthCells.map((cell, idx) => {
                if (!cell) return <View key={`empty_${idx}`} style={styles.dayCell} />;
                const isSelected = cell === value;
                const isToday = cell === today;
                const disabled = disableFuture && cell > today;
                const dayNum = Number(cell.slice(-2));
                return (
                  <Pressable
                    key={cell}
                    disabled={disabled}
                    onPress={() => {
                      onChange(cell);
                      setCalendarOpen(false);
                    }}
                    style={[
                      styles.dayCell,
                      isToday && !isSelected && styles.dayToday,
                      isSelected && styles.daySelected,
                      disabled && { opacity: 0.25 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNum,
                        isToday && !isSelected && { color: colors.primary.DEFAULT, fontWeight: typography.weights.bold },
                        isSelected && { color: colors.text.inverted, fontWeight: typography.weights.bold },
                      ]}
                    >
                      {dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => {
                onChange(today);
                setCalendarOpen(false);
              }}
              style={styles.todayBtn}
            >
              <Text style={styles.todayBtnText}>Revenir à aujourd'hui</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.text.primary,
  },
  quickRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  quickChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.full,
    backgroundColor: colors.brands.waveBg,
  },
  quickChipOn: { backgroundColor: colors.primary.DEFAULT },
  quickText: { fontSize: typography.sizes.caption, color: colors.text.primary, fontWeight: typography.weights.medium },
  quickTextOn: { color: colors.text.inverted, fontWeight: typography.weights.bold },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  stepBtn: {
    width: 38,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.sm,
  },
  dateText: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.text.primary,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: spacing.base,
  },
  calBox: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.base,
    gap: spacing.sm,
  },
  calHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calTitle: {
    fontSize: typography.sizes.subtitle,
    fontWeight: typography.weights.bold,
    color: colors.text.primary,
  },
  monthBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  monthNavBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    backgroundColor: colors.brands.waveBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.primary.dark,
  },
  weekRow: { flexDirection: 'row' },
  weekText: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.bold,
    color: colors.text.secondary,
    paddingVertical: 4,
  },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  dayToday: {
    borderWidth: 1,
    borderColor: colors.primary.DEFAULT,
    backgroundColor: colors.primary.subtle,
  },
  daySelected: { backgroundColor: colors.primary.DEFAULT },
  dayNum: { fontSize: typography.sizes.bodySm, color: colors.text.primary },
  todayBtn: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.brands.waveBg,
  },
  todayBtnText: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.primary.DEFAULT,
  },
});
