/**
 * Détails d'une opération + Modification (sans suppression) + Journal des Logs — GERETOU
 * Règle métier : une opération peut être inspectée et modifiée avec traçabilité complète,
 * mais jamais supprimée depuis l'historique.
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
import {
  X,
  Pencil,
  History,
  ArrowLeft,
  Check,
  TriangleAlert,
  ShieldCheck,
  CalendarDays,
  Wallet,
  Tag,
  FileText,
  ArrowRight,
} from 'lucide-react-native';
import { AmountCard } from './AmountCard';
import { AccountSelector } from './AccountSelector';
import { CategoryGrid } from './CategoryGrid';
import { DatePickerField, dayToIsoWithCurrentTime, isoToDayString } from '../common/DatePickerField';
import { CategoryIcon } from '../common/AppIcons';
import { TransactionService } from '../../services/transaction/transactionService';
import { describeTransaction, PROVENANCE_LABELS } from '../../services/transaction/labels';
import { ACCOUNT_TYPE_LABELS } from '../../services/dashboard/dashboardData';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';
import { useTransactionStore } from '../../store/useTransactionStore';
import { showToast } from '../../store/useToastStore';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import {
  AuditLogItem,
  Category,
  IncomeProvenance,
  Transaction,
  TransactionNature,
  TransactionUrgency,
} from '../../types/database';
import { colors, radii, spacing, typography, formatFCFA } from '../../theme/tokens';

const NATURES: { value: TransactionNature; label: string }[] = [
  { value: 'REGULAR', label: 'Régulière' },
  { value: 'UNEXPECTED', label: 'Imprévue' },
  { value: 'REIMBURSABLE', label: 'Remboursable' },
];

const URGENCIES: { value: TransactionUrgency; label: string }[] = [
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'Important' },
  { value: 'CRITICAL', label: 'Urgent' },
];

const PROVENANCE_LIST: IncomeProvenance[] = [
  'SALARY',
  'FREELANCE',
  'MISSION',
  'SALE',
  'GIFT',
  'LOAN',
  'OTHER',
];

function safeParse(raw?: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function describeDiff(log: AuditLogItem): string[] {
  const oldD = safeParse(log.old_data);
  const newD = safeParse(log.new_data);
  if (log.action === 'CREATE' || !oldD) {
    const lines: string[] = [];
    if (newD?.amount !== undefined) lines.push(`Montant : ${formatFCFA(Number(newD.amount))}`);
    if (newD?.account_name) lines.push(`Compte : ${String(newD.account_name)}`);
    if (newD?.category_name) lines.push(`Catégorie : ${String(newD.category_name)}`);
    if (newD?.notes) lines.push(`Motif : ${String(newD.notes)}`);
    return lines.length > 0 ? lines : ['Création de l’opération'];
  }
  if (!newD) return [];
  const diffs: string[] = [];
  if (oldD.amount !== newD.amount) {
    diffs.push(`Montant : ${formatFCFA(Number(oldD.amount ?? 0))} → ${formatFCFA(Number(newD.amount ?? 0))}`);
  }
  if (oldD.account_name !== newD.account_name && (oldD.account_name || newD.account_name)) {
    diffs.push(`Compte : ${String(oldD.account_name ?? '—')} → ${String(newD.account_name ?? '—')}`);
  }
  if (
    oldD.destination_account_name !== newD.destination_account_name &&
    (oldD.destination_account_name || newD.destination_account_name)
  ) {
    diffs.push(
      `Destination : ${String(oldD.destination_account_name ?? '—')} → ${String(newD.destination_account_name ?? '—')}`
    );
  }
  if (oldD.category_name !== newD.category_name && (oldD.category_name || newD.category_name)) {
    diffs.push(`Catégorie : ${String(oldD.category_name ?? 'Sans')} → ${String(newD.category_name ?? 'Sans')}`);
  }
  if (String(oldD.date ?? '').slice(0, 10) !== String(newD.date ?? '').slice(0, 10)) {
    diffs.push(
      `Date : ${String(oldD.date ?? '').slice(0, 10)} → ${String(newD.date ?? '').slice(0, 10)}`
    );
  }
  if ((oldD.notes ?? '') !== (newD.notes ?? '')) {
    diffs.push(`Motif : « ${String(oldD.notes ?? 'vide')} » → « ${String(newD.notes ?? 'vide')} »`);
  }
  if (oldD.nature !== newD.nature && newD.nature) {
    diffs.push(`Nature : ${String(oldD.nature)} → ${String(newD.nature)}`);
  }
  if (oldD.urgency !== newD.urgency && newD.urgency) {
    diffs.push(`Importance : ${String(oldD.urgency)} → ${String(newD.urgency)}`);
  }
  if (oldD.provenance !== newD.provenance && newD.provenance) {
    diffs.push(`Provenance : ${String(oldD.provenance ?? '—')} → ${String(newD.provenance)}`);
  }
  return diffs.length > 0 ? diffs : ['Mise à jour enregistrée'];
}

interface TransactionDetailModalProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
  onUpdated?: (updated: Transaction) => void;
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  visible,
  transaction,
  onClose,
  onUpdated,
}) => {
  const keyboardHeight = useKeyboardHeight();
  const { currentUser, recordActivity } = useAuthStore();
  const { summary, fetchWallet } = useWalletStore();
  const { editTransaction, addCustomCategory } = useTransactionStore();

  const [tx, setTx] = useState<Transaction | null>(transaction);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [editing, setEditing] = useState(false);

  // Champs d'édition
  const [amount, setAmount] = useState(0);
  const [accountId, setAccountId] = useState('');
  const [destAccountId, setDestAccountId] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [day, setDay] = useState(isoToDayString(null));
  const [notes, setNotes] = useState('');
  const [nature, setNature] = useState<TransactionNature>('REGULAR');
  const [urgency, setUrgency] = useState<TransactionUrgency>('NORMAL');
  const [provenance, setProvenance] = useState<IncomeProvenance>('OTHER');
  const [reason, setReason] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const accounts = summary.accounts.filter((a) => a.is_archived === 0);

  const loadDetailsAndLogs = async (target: Transaction) => {
    setLogsLoading(true);
    try {
      if (currentUser?.id) {
        const fresh = await TransactionService.getTransactionById(currentUser.id, target.id);
        if (fresh) setTx(fresh);
      }
      const list = await TransactionService.getAuditLogsForTransaction(target.id);
      setLogs(list);
    } catch {
      setLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  useEffect(() => {
    if (!visible || !transaction) return;
    setTx(transaction);
    setEditing(false);
    setError(null);
    loadDetailsAndLogs(transaction);
  }, [visible, transaction?.id]);

  const startEdit = async () => {
    if (!tx) return;
    recordActivity();
    setAmount(tx.amount);
    setAccountId(tx.account_id);
    setDestAccountId(tx.destination_account_id ?? '');
    setCategoryId(tx.category_id ?? '');
    setDay(isoToDayString(tx.date));
    setNotes(tx.notes ?? '');
    setNature(tx.nature);
    setUrgency(tx.urgency);
    if (tx.provenance && tx.provenance in PROVENANCE_LABELS) {
      setProvenance(tx.provenance as IncomeProvenance);
    } else {
      setProvenance('OTHER');
    }
    setReason('');
    setError(null);

    if (tx.type === 'EXPENSE' || tx.type === 'INCOME') {
      const cats = await TransactionService.getCategories(tx.type);
      setCategories(cats);
    } else {
      setCategories([]);
    }
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!tx || !currentUser) return;
    recordActivity();
    if (amount <= 0) return setError('Le montant doit être supérieur à 0 FCFA.');
    if (!accountId) return setError('Choisissez un compte.');
    if (tx.type === 'TRANSFER' && (!destAccountId || destAccountId === accountId)) {
      return setError('Les deux comptes du virement doivent être différents.');
    }

    setSaving(true);
    const res = await editTransaction({
      userId: currentUser.id,
      txId: tx.id,
      amount,
      accountId,
      destinationAccountId: tx.type === 'TRANSFER' ? destAccountId : null,
      categoryId: tx.type === 'TRANSFER' ? null : categoryId || null,
      nature: tx.type === 'EXPENSE' ? nature : tx.nature,
      urgency: tx.type === 'EXPENSE' ? urgency : tx.urgency,
      provenance:
        tx.type === 'INCOME' && tx.provenance !== 'DEBT_IN' && tx.provenance !== 'DEBT_OUT'
          ? provenance
          : tx.provenance ?? null,
      date: dayToIsoWithCurrentTime(day),
      notes: notes.trim() || null,
      reason: reason.trim() || 'Modification manuelle',
    });
    setSaving(false);

    if (res.error || !res.transaction) {
      return setError(res.error || 'Modification impossible.');
    }

    await fetchWallet(currentUser.id);
    setTx(res.transaction);
    setEditing(false);
    await loadDetailsAndLogs(res.transaction);
    onUpdated?.(res.transaction);
    showToast({
      kind: 'success',
      title: 'Opération modifiée',
      message: 'Les soldes et les logs ont été mis à jour.',
    });
  };

  if (!tx) return null;

  const isExp = tx.type === 'EXPENSE';
  const isTransfer = tx.type === 'TRANSFER';
  const toneColor = isTransfer
    ? colors.text.secondary
    : isExp
      ? colors.accent.danger
      : colors.primary.DEFAULT;
  const { title, kind } = describeTransaction(tx);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={[styles.backdrop, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
          <View style={[styles.sheet, keyboardHeight > 0 && { maxHeight: '96%' }]}>
            <View style={styles.header}>
              {editing ? (
                <Pressable
                  onPress={() => setEditing(false)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Annuler l'édition"
                  style={styles.iconBtn}
                >
                  <ArrowLeft size={20} color={colors.text.primary} />
                </Pressable>
              ) : (
                <View style={{ width: 36 }} />
              )}
              <Text style={styles.headerTitle}>
                {editing ? "Modifier l'opération" : "Détails de l'opération"}
              </Text>
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                style={styles.iconBtn}
              >
                <X size={20} color={colors.text.primary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              {!editing ? (
                <>
                  {/* Carte principale */}
                  <View style={styles.heroCard}>
                    <View style={styles.typePill}>
                      <Text style={styles.typePillText}>
                        {isTransfer ? 'Virement interne' : isExp ? 'Dépense' : 'Entrée / Revenu'}
                      </Text>
                    </View>
                    <Text style={[styles.heroAmount, { color: toneColor }]}>
                      {isTransfer ? '' : isExp ? '-' : '+'}
                      {formatFCFA(tx.amount)}
                    </Text>
                    <Text style={styles.heroTitle}>{title}</Text>
                    {kind ? <Text style={styles.heroSub}>{kind}</Text> : null}
                  </View>

                  {/* Informations détaillées */}
                  <View style={styles.detailCard}>
                    <View style={styles.detailRow}>
                      <View style={styles.detailLabelRow}>
                        <CalendarDays size={15} color={colors.text.secondary} />
                        <Text style={styles.detailLabel}>Date</Text>
                      </View>
                      <Text style={styles.detailVal}>{formatDateTime(tx.date)}</Text>
                    </View>

                    <View style={styles.detailRow}>
                      <View style={styles.detailLabelRow}>
                        <Wallet size={15} color={colors.text.secondary} />
                        <Text style={styles.detailLabel}>
                          {isTransfer ? 'De → Vers' : isExp ? 'Endroit débité' : 'Endroit crédité'}
                        </Text>
                      </View>
                      <Text style={styles.detailVal}>
                        {tx.account_name ?? 'Compte'}
                        {tx.account_type ? ` (${ACCOUNT_TYPE_LABELS[tx.account_type]})` : ''}
                        {isTransfer && tx.destination_account_name
                          ? ` → ${tx.destination_account_name}`
                          : ''}
                      </Text>
                    </View>

                    {!isTransfer ? (
                      <View style={styles.detailRow}>
                        <View style={styles.detailLabelRow}>
                          <Tag size={15} color={colors.text.secondary} />
                          <Text style={styles.detailLabel}>Catégorie</Text>
                        </View>
                        <View style={styles.catBadge}>
                          <CategoryIcon
                            name={tx.category_icon}
                            size={14}
                            color={tx.category_color || colors.primary.DEFAULT}
                          />
                          <Text style={styles.detailVal}>
                            {tx.category_name || 'Sans catégorie'}
                          </Text>
                        </View>
                      </View>
                    ) : null}

                    {tx.type === 'INCOME' && tx.provenance && tx.provenance in PROVENANCE_LABELS ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Provenance</Text>
                        <Text style={styles.detailVal}>
                          {PROVENANCE_LABELS[tx.provenance as IncomeProvenance]}
                        </Text>
                      </View>
                    ) : null}

                    {tx.type === 'EXPENSE' ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Nature / Urgence</Text>
                        <Text style={styles.detailVal}>
                          {NATURES.find((n) => n.value === tx.nature)?.label ?? tx.nature} ·{' '}
                          {URGENCIES.find((u) => u.value === tx.urgency)?.label ?? tx.urgency}
                        </Text>
                      </View>
                    ) : null}

                    <View style={[styles.detailRow, { borderBottomWidth: 0 }]}>
                      <View style={styles.detailLabelRow}>
                        <FileText size={15} color={colors.text.secondary} />
                        <Text style={styles.detailLabel}>Notes / Motif</Text>
                      </View>
                      <Text style={[styles.detailVal, { flex: 1, textAlign: 'right' }]}>
                        {tx.notes?.trim() || 'Aucune note'}
                      </Text>
                    </View>
                  </View>

                  {/* Protection sans suppression */}
                  <View style={styles.protectNote}>
                    <ShieldCheck size={16} color={colors.primary.DEFAULT} />
                    <Text style={styles.protectText}>
                      Cette opération ne peut pas être supprimée pour préserver la fiabilité de vos comptes. Vous pouvez la modifier à tout moment ci-dessous.
                    </Text>
                  </View>

                  {/* Journal des logs */}
                  <View style={styles.logsSection}>
                    <View style={styles.logsHeader}>
                      <History size={16} color={colors.primary.dark} />
                      <Text style={styles.logsTitle}>
                        Journal des modifications (Logs · {logs.length})
                      </Text>
                    </View>

                    {logsLoading ? (
                      <ActivityIndicator color={colors.primary.DEFAULT} />
                    ) : logs.length === 0 ? (
                      <Text style={styles.logsEmpty}>
                        Aucun log enregistré pour cette opération.
                      </Text>
                    ) : (
                      logs.map((log) => {
                        const lines = describeDiff(log);
                        return (
                          <View key={log.id} style={styles.logItem}>
                            <View style={styles.logTop}>
                              <View
                                style={[
                                  styles.logBadge,
                                  log.action === 'UPDATE' && styles.logBadgeUpdate,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.logBadgeText,
                                    log.action === 'UPDATE' && { color: '#B45309' },
                                  ]}
                                >
                                  {log.action === 'CREATE'
                                    ? 'CRÉATION'
                                    : log.action === 'UPDATE'
                                      ? 'MODIFICATION'
                                      : log.action}
                                </Text>
                              </View>
                              <Text style={styles.logDate}>{formatDateTime(log.modified_at)}</Text>
                            </View>
                            {log.reason ? (
                              <Text style={styles.logReason}>Motif : {log.reason}</Text>
                            ) : null}
                            {lines.map((line, i) => (
                              <View key={i} style={styles.logDiffRow}>
                                <ArrowRight size={12} color={colors.text.secondary} />
                                <Text style={styles.logDiffText}>{line}</Text>
                              </View>
                            ))}
                          </View>
                        );
                      })
                    )}
                  </View>
                </>
              ) : (
                <>
                  {/* Formulaire d'édition */}
                  <AmountCard
                    label="Montant corrigé"
                    amount={amount}
                    onChange={setAmount}
                    presets={[1000, 5000, 10000, 25000]}
                    tone={isExp ? 'expense' : 'income'}
                  />

                  <DatePickerField label="Date de l'opération" value={day} onChange={setDay} />

                  <View>
                    <Text style={styles.fieldLabel}>Motif / Détails</Text>
                    <TextInput
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="Description de l'opération…"
                      placeholderTextColor={colors.text.muted}
                      maxLength={120}
                      style={styles.input}
                    />
                  </View>

                  <AccountSelector
                    accounts={accounts}
                    selectedAccountId={accountId}
                    onSelectAccount={setAccountId}
                    label={isTransfer ? 'Compte source' : 'Endroit / Compte'}
                  />

                  {isTransfer ? (
                    <AccountSelector
                      accounts={accounts.filter((a) => a.id !== accountId)}
                      selectedAccountId={destAccountId}
                      onSelectAccount={setDestAccountId}
                      label="Compte destinataire"
                    />
                  ) : (
                    <CategoryGrid
                      categories={categories}
                      selectedCategoryId={categoryId}
                      onSelectCategory={setCategoryId}
                      onAddCategory={async (name, icon, color) => {
                        const created = await addCustomCategory(
                          name,
                          icon,
                          color,
                          tx.type === 'INCOME' ? 'INCOME' : 'EXPENSE'
                        );
                        if (created) {
                          const refreshed = await TransactionService.getCategories(
                            tx.type === 'INCOME' ? 'INCOME' : 'EXPENSE'
                          );
                          setCategories(refreshed);
                          setCategoryId(created.id);
                        }
                        return !!created;
                      }}
                    />
                  )}

                  {tx.type === 'EXPENSE' ? (
                    <View style={styles.box}>
                      <Text style={styles.fieldLabel}>Typologie & Importance</Text>
                      <View style={styles.chipsWrap}>
                        {NATURES.map((n) => (
                          <Pressable
                            key={n.value}
                            onPress={() => setNature(n.value)}
                            style={[styles.chip, nature === n.value && styles.chipOn]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                nature === n.value && styles.chipTextOn,
                              ]}
                            >
                              {n.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <View style={[styles.chipsWrap, { marginTop: 6 }]}>
                        {URGENCIES.map((u) => (
                          <Pressable
                            key={u.value}
                            onPress={() => setUrgency(u.value)}
                            style={[styles.chip, urgency === u.value && styles.chipOn]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                urgency === u.value && styles.chipTextOn,
                              ]}
                            >
                              {u.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  {tx.type === 'INCOME' &&
                  tx.provenance !== 'DEBT_IN' &&
                  tx.provenance !== 'DEBT_OUT' ? (
                    <View style={styles.box}>
                      <Text style={styles.fieldLabel}>Provenance</Text>
                      <View style={styles.chipsWrap}>
                        {PROVENANCE_LIST.map((p) => (
                          <Pressable
                            key={p}
                            onPress={() => setProvenance(p)}
                            style={[styles.chip, provenance === p && styles.chipOn]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                provenance === p && styles.chipTextOn,
                              ]}
                            >
                              {PROVENANCE_LABELS[p]}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  <View>
                    <Text style={styles.fieldLabel}>Raison de la modification (pour le log)</Text>
                    <TextInput
                      value={reason}
                      onChangeText={setReason}
                      placeholder="ex : Correction du prix ou de la date…"
                      placeholderTextColor={colors.text.muted}
                      maxLength={100}
                      style={styles.input}
                    />
                  </View>
                </>
              )}
            </ScrollView>

            <View style={styles.footer}>
              {error ? (
                <View style={styles.errorBox} accessibilityRole="alert">
                  <TriangleAlert size={16} color={colors.accent.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {!editing ? (
                <Pressable
                  onPress={startEdit}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
                >
                  <Pencil size={18} color={colors.text.inverted} />
                  <Text style={styles.ctaText}>Modifier cette opération</Text>
                </Pressable>
              ) : (
                <View style={styles.footerRow}>
                  <Pressable
                    onPress={() => setEditing(false)}
                    disabled={saving}
                    style={styles.cancelBtn}
                  >
                    <Text style={styles.cancelText}>Annuler</Text>
                  </Pressable>
                  <Pressable
                    onPress={saveEdit}
                    disabled={saving}
                    style={[styles.cta, { flex: 1.5 }]}
                  >
                    {saving ? (
                      <ActivityIndicator color={colors.text.inverted} />
                    ) : (
                      <Check size={18} color={colors.text.inverted} />
                    )}
                    <Text style={styles.ctaText}>Enregistrer</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.surface.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  headerTitle: { fontSize: typography.sizes.subtitle, fontWeight: typography.weights.bold, color: colors.text.primary },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.muted },
  content: { padding: spacing.base, gap: spacing.md, paddingBottom: spacing.xl },
  heroCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 4,
  },
  typePill: {
    backgroundColor: colors.brands.waveBg,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
    marginBottom: 4,
  },
  typePillText: { fontSize: typography.sizes.caption, fontWeight: typography.weights.bold, color: colors.primary.dark },
  heroAmount: { fontSize: 30, fontWeight: typography.weights.extrabold },
  heroTitle: { fontSize: typography.sizes.subtitle, fontWeight: typography.weights.bold, color: colors.text.primary, textAlign: 'center' },
  heroSub: { fontSize: typography.sizes.bodySm, color: colors.text.secondary },
  detailCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.base,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.muted,
  },
  detailLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailLabel: { fontSize: typography.sizes.bodySm, color: colors.text.secondary },
  detailVal: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.primary },
  catBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  protectNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.primary.subtle,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  protectText: { flex: 1, fontSize: typography.sizes.caption, lineHeight: 18, color: colors.primary.dark },
  logsSection: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.base,
    gap: spacing.sm,
  },
  logsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  logsTitle: { fontSize: typography.sizes.body, fontWeight: typography.weights.bold, color: colors.primary.dark },
  logsEmpty: { fontSize: typography.sizes.bodySm, color: colors.text.muted },
  logItem: {
    borderTopWidth: 1,
    borderTopColor: colors.surface.muted,
    paddingTop: spacing.sm,
    gap: 4,
  },
  logTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logBadge: {
    backgroundColor: colors.primary.subtle,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.sm,
  },
  logBadgeUpdate: { backgroundColor: colors.accent.warningBg },
  logBadgeText: { fontSize: 10, fontWeight: typography.weights.bold, color: colors.primary.DEFAULT },
  logDate: { fontSize: typography.sizes.caption, color: colors.text.secondary },
  logReason: { fontSize: typography.sizes.caption, fontWeight: typography.weights.semibold, color: colors.text.primary },
  logDiffRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  logDiffText: { flex: 1, fontSize: typography.sizes.caption, color: colors.text.secondary },
  fieldLabel: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.primary, marginBottom: 6 },
  input: {
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    fontSize: typography.sizes.body,
    color: colors.text.primary,
  },
  box: {
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.brands.waveBg,
  },
  chipOn: { backgroundColor: colors.primary.DEFAULT },
  chipText: { fontSize: typography.sizes.caption, color: colors.text.primary },
  chipTextOn: { color: colors.text.inverted, fontWeight: typography.weights.bold },
  footer: {
    padding: spacing.base,
    backgroundColor: colors.surface.card,
    borderTopWidth: 1,
    borderTopColor: colors.surface.border,
  },
  footerRow: { flexDirection: 'row', gap: spacing.sm },
  cancelBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: typography.sizes.body, fontWeight: typography.weights.semibold, color: colors.text.secondary },
  cta: {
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
