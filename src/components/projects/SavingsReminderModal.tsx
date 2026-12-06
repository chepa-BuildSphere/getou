/**
 * Modale de création / modification d'un rappel personnalisé d'épargne — GERETOU
 * L'utilisateur saisit lui-même : titre, montant, message personnalisé, projet/coffre, date, heure et récurrence.
 */

import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { X, Check, TriangleAlert, Trash2, AlarmClock, BellRing, Repeat } from 'lucide-react-native';
import { AmountCard } from '../transaction/AmountCard';
import { DatePickerField } from '../common/DatePickerField';
import { SAVINGS_RECURRENCE_LABELS } from '../../services/savings/savingsReminderCore';
import { toDayString } from '../../services/agenda/deadlineCore';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { useAuthStore } from '../../store/useAuthStore';
import { useSavingsReminderStore } from '../../store/useSavingsReminderStore';
import { useCommitmentStore } from '../../store/useCommitmentStore';
import { useWalletStore } from '../../store/useWalletStore';
import { showToast } from '../../store/useToastStore';
import { notificationsSupported } from '../../services/agenda/deadlineNotifications';
import { SavingsReminder, SavingsReminderRecurrence } from '../../types/database';
import { colors, radii, spacing, typography, formatFCFA } from '../../theme/tokens';

const TIMES = ['07:00', '09:00', '12:00', '18:00', '20:00'];
const RECURRENCES: SavingsReminderRecurrence[] = ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY'];

interface SavingsReminderModalProps {
  visible: boolean;
  editing?: SavingsReminder | null;
  onClose: () => void;
}

export const SavingsReminderModal: React.FC<SavingsReminderModalProps> = ({
  visible,
  editing,
  onClose,
}) => {
  const keyboardHeight = useKeyboardHeight();
  const { currentUser, recordActivity } = useAuthStore();
  const { save, remove } = useSavingsReminderStore();
  const { projects } = useCommitmentStore();
  const { summary } = useWalletStore();

  const accounts = summary.accounts.filter((a) => !a.is_archived);
  const activeProjects = projects.filter((p) => p.status === 'ACTIVE' || p.status === 'IDEA');

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [message, setMessage] = useState('');
  const [remindDate, setRemindDate] = useState(toDayString(new Date()));
  const [remindTime, setRemindTime] = useState('09:00');
  const [recurrence, setRecurrence] = useState<SavingsReminderRecurrence>('MONTHLY');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle(editing?.title ?? '');
    setAmount(editing?.amount ?? 0);
    setMessage(editing?.message ?? '');
    setRemindDate(editing?.remind_date ?? toDayString(new Date()));
    setRemindTime(editing?.remind_time ?? '09:00');
    setRecurrence(editing?.recurrence ?? 'MONTHLY');
    setProjectId(editing?.project_id ?? null);
    setAccountId(editing?.account_id ?? null);
    setError(null);
    setConfirmDelete(false);
  }, [visible, editing?.id]);

  const submit = async () => {
    if (!currentUser) return;
    recordActivity();
    setError(null);
    setBusy(true);
    const err = await save(
      {
        userId: currentUser.id,
        title,
        amount,
        message: message.trim() || null,
        projectId,
        accountId,
        remindDate,
        remindTime: remindTime.trim(),
        recurrence,
        isActive: true,
      },
      editing?.id
    );
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    showToast({
      kind: 'success',
      title: editing ? 'Rappel modifié' : 'Rappel d’épargne programmé',
      message: notificationsSupported
        ? `Notification prévue le ${remindDate} à ${remindTime} (${formatFCFA(amount)}).`
        : `${title.trim()} · ${formatFCFA(amount)} le ${remindDate} à ${remindTime}.`,
    });
    onClose();
  };

  const handleDelete = async () => {
    if (!currentUser || !editing) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    const err = await remove(currentUser.id, editing.id);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    showToast({ kind: 'info', title: 'Rappel supprimé' });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={[styles.backdrop, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
          <View style={[styles.sheet, keyboardHeight > 0 && { maxHeight: '95%' }]}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>
                {editing ? "Modifier le rappel d'épargne" : "Nouveau rappel d'épargne"}
              </Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fermer">
                <X size={22} color={colors.text.primary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <AmountCard
                label="Montant à mettre de côté"
                amount={amount}
                onChange={setAmount}
                presets={[5000, 10000, 25000, 50000]}
                tone="income"
              />

              <View style={styles.card}>
                <Text style={styles.label}>Titre du rappel *</Text>
                <TextInput
                  value={title}
                  onChangeText={(t) => {
                    setTitle(t);
                    setError(null);
                  }}
                  placeholder="ex : Épargne Loyer, Cotisation Terrain…"
                  placeholderTextColor={colors.text.muted}
                  maxLength={60}
                  style={styles.input}
                />

                <Text style={styles.label}>Détails / Message de la notification</Text>
                <TextInput
                  value={message}
                  onChangeText={setMessage}
                  placeholder="Entrez vos propres détails (ex : Mettre de côté dès que le salaire tombe)"
                  placeholderTextColor={colors.text.muted}
                  multiline
                  numberOfLines={3}
                  maxLength={180}
                  style={[styles.input, styles.textarea]}
                />
              </View>

              <View style={styles.card}>
                <DatePickerField label="Date du rappel" value={remindDate} onChange={setRemindDate} />

                <View style={styles.inline}>
                  <AlarmClock size={15} color={colors.text.secondary} />
                  <Text style={styles.label}>Heure de la notification</Text>
                </View>
                <View style={styles.chipsRow}>
                  {TIMES.map((t) => (
                    <Pressable
                      key={t}
                      onPress={() => setRemindTime(t)}
                      style={[styles.chip, remindTime === t && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, remindTime === t && styles.chipTextOn]}>{t}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={remindTime}
                  onChangeText={setRemindTime}
                  placeholder="HH:MM (ex: 19:30)"
                  placeholderTextColor={colors.text.muted}
                  maxLength={5}
                  style={[styles.input, { marginTop: 4 }]}
                />

                <View style={styles.inline}>
                  <Repeat size={15} color={colors.text.secondary} />
                  <Text style={styles.label}>Fréquence du rappel</Text>
                </View>
                <View style={styles.chipsRow}>
                  {RECURRENCES.map((r) => (
                    <Pressable
                      key={r}
                      onPress={() => setRecurrence(r)}
                      style={[styles.chip, recurrence === r && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, recurrence === r && styles.chipTextOn]}>
                        {SAVINGS_RECURRENCE_LABELS[r]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {activeProjects.length > 0 ? (
                <View style={styles.card}>
                  <Text style={styles.label}>Projet d'épargne lié (optionnel)</Text>
                  <View style={styles.chipsRow}>
                    <Pressable
                      onPress={() => setProjectId(null)}
                      style={[styles.chip, projectId === null && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, projectId === null && styles.chipTextOn]}>Aucun</Text>
                    </Pressable>
                    {activeProjects.map((p) => (
                      <Pressable
                        key={p.id}
                        onPress={() => setProjectId(p.id)}
                        style={[styles.chip, projectId === p.id && styles.chipOn]}
                      >
                        <Text style={[styles.chipText, projectId === p.id && styles.chipTextOn]}>{p.title}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {accounts.length > 0 ? (
                <View style={styles.card}>
                  <Text style={styles.label}>Compte / Coffre cible (optionnel)</Text>
                  <View style={styles.chipsRow}>
                    <Pressable
                      onPress={() => setAccountId(null)}
                      style={[styles.chip, accountId === null && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, accountId === null && styles.chipTextOn]}>Au choix</Text>
                    </Pressable>
                    {accounts.map((a) => (
                      <Pressable
                        key={a.id}
                        onPress={() => setAccountId(a.id)}
                        style={[styles.chip, accountId === a.id && styles.chipOn]}
                      >
                        <Text style={[styles.chipText, accountId === a.id && styles.chipTextOn]}>{a.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.footer}>
              {error ? (
                <View style={styles.errorBox} accessibilityRole="alert">
                  <TriangleAlert size={16} color={colors.accent.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
              <View style={styles.footerRow}>
                {editing ? (
                  <Pressable
                    onPress={handleDelete}
                    disabled={busy}
                    style={[styles.delBtn, confirmDelete && styles.delBtnOn]}
                  >
                    <Trash2 size={18} color={confirmDelete ? colors.text.inverted : colors.accent.danger} />
                    <Text style={[styles.delText, confirmDelete && { color: colors.text.inverted }]}>
                      {confirmDelete ? 'Confirmer' : 'Supprimer'}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={submit}
                  disabled={busy}
                  style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.text.inverted} />
                  ) : (
                    <BellRing size={18} color={colors.text.inverted} />
                  )}
                  <Text style={styles.ctaText}>
                    {editing ? 'Mettre à jour' : 'Programmer le rappel'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', backgroundColor: colors.surface.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.base,
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  headerTitle: { fontSize: typography.sizes.subtitle, fontWeight: typography.weights.bold, color: colors.text.primary },
  content: { padding: spacing.base, gap: spacing.md },
  card: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.base,
    gap: spacing.xs,
  },
  label: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.primary },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs },
  input: {
    backgroundColor: colors.surface.canvas,
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    fontSize: typography.sizes.bodySm,
    color: colors.text.primary,
  },
  textarea: { minHeight: 72, paddingVertical: spacing.sm, textAlignVertical: 'top' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.full, backgroundColor: colors.brands.waveBg },
  chipOn: { backgroundColor: colors.primary.DEFAULT },
  chipText: { fontSize: typography.sizes.caption, color: colors.text.primary, fontWeight: typography.weights.medium },
  chipTextOn: { color: colors.text.inverted, fontWeight: typography.weights.bold },
  footer: { padding: spacing.base, backgroundColor: colors.surface.card, borderTopWidth: 1, borderTopColor: colors.surface.border },
  footerRow: { flexDirection: 'row', gap: spacing.sm },
  delBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    minHeight: 50,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.accent.dangerBorder,
    backgroundColor: colors.accent.dangerBg,
  },
  delBtnOn: { backgroundColor: colors.accent.danger, borderColor: colors.accent.danger },
  delText: { color: colors.accent.danger, fontWeight: typography.weights.bold },
  cta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 50,
    borderRadius: radii.lg,
    backgroundColor: colors.primary.DEFAULT,
  },
  ctaText: { color: colors.text.inverted, fontSize: typography.sizes.body, fontWeight: typography.weights.bold },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent.dangerBg,
    borderColor: colors.accent.dangerBorder,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorText: { flex: 1, color: colors.accent.danger, fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold },
});
