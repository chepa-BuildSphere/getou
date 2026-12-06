/**
 * Historique complet des opérations & Journal des Logs — GERETOU
 * Permet de voir toutes les opérations, filtrer par type, compte/endroit, jour/mois/intervalle,
 * cliquer pour voir les détails, modifier sans supprimer et consulter les logs d'audit.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {
  ArrowLeft,
  Search,
  History,
  ReceiptText,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  CircleX,
} from 'lucide-react-native';
import { CategoryIcon } from '../../components/common/AppIcons';
import { DatePickerField } from '../../components/common/DatePickerField';
import { TransactionDetailModal } from '../../components/transaction/TransactionDetailModal';
import { TransactionService } from '../../services/transaction/transactionService';
import { AuditLogWithTx } from '../../services/transaction/transactionCore';
import { describeTransaction } from '../../services/transaction/labels';
import { ACCOUNT_TYPE_LABELS, relativeDate } from '../../services/dashboard/dashboardData';
import { toDayString } from '../../services/agenda/deadlineCore';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';
import { useNavStore } from '../../store/useNavStore';
import { Transaction, TransactionType } from '../../types/database';
import { ACCOUNT_BRAND } from '../../theme/brand';
import { colors, radii, spacing, typography, formatFCFA } from '../../theme/tokens';

type ViewTab = 'OPERATIONS' | 'LOGS';
type DateFilterMode = 'ALL' | 'DAY' | 'MONTH' | 'RANGE';

export const OperationsScreen: React.FC = () => {
  const { currentUser, recordActivity } = useAuthStore();
  const { summary, fetchWallet } = useWalletStore();
  const { goBack } = useNavStore();

  const uid = currentUser?.id ?? '';
  const accounts = summary.accounts.filter((a) => !a.is_archived);

  const [viewTab, setViewTab] = useState<ViewTab>('OPERATIONS');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [logs, setLogs] = useState<AuditLogWithTx[]>([]);
  const [loading, setLoading] = useState(true);

  const [typeFilter, setTypeFilter] = useState<TransactionType | 'ALL'>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [dateMode, setDateMode] = useState<DateFilterMode>('ALL');
  const [dayValue, setDayValue] = useState(toDayString(new Date()));
  const [monthCursor, setMonthCursor] = useState(() => {
    const n = new Date();
    return { year: n.getFullYear(), month: n.getMonth() };
  });
  const [rangeStart, setRangeStart] = useState(() => {
    const n = new Date();
    return toDayString(new Date(n.getFullYear(), n.getMonth(), 1));
  });
  const [rangeEnd, setRangeEnd] = useState(toDayString(new Date()));

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const dateBounds = useMemo(() => {
    if (dateMode === 'DAY') return { startDate: dayValue, endDate: dayValue };
    if (dateMode === 'MONTH') {
      const s = new Date(monthCursor.year, monthCursor.month, 1);
      const e = new Date(monthCursor.year, monthCursor.month + 1, 0);
      return { startDate: toDayString(s), endDate: toDayString(e) };
    }
    if (dateMode === 'RANGE') {
      return rangeStart <= rangeEnd
        ? { startDate: rangeStart, endDate: rangeEnd }
        : { startDate: rangeEnd, endDate: rangeStart };
    }
    return { startDate: null, endDate: null };
  }, [dateMode, dayValue, monthCursor, rangeStart, rangeEnd]);

  const loadData = async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const [txList, logList] = await Promise.all([
        TransactionService.getTransactions(uid, {
          type: typeFilter,
          accountId: accountFilter === 'ALL' ? null : accountFilter,
          startDate: dateBounds.startDate,
          endDate: dateBounds.endDate,
          search: search.trim() || null,
          limit: 500,
        }),
        TransactionService.getAllAuditLogs(uid, 200),
      ]);
      setTransactions(txList);
      setLogs(logList);
    } catch (e) {
      console.error('[GERETOU] Erreur chargement opérations:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (uid) fetchWallet(uid);
  }, [uid]);

  useEffect(() => {
    loadData();
  }, [uid, typeFilter, accountFilter, dateBounds.startDate, dateBounds.endDate, search]);

  const totals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const t of transactions) {
      if (t.type === 'INCOME') inc += t.amount;
      else if (t.type === 'EXPENSE') exp += t.amount;
    }
    return { inc, exp };
  }, [transactions]);

  const stepMonth = (delta: number) => {
    const d = new Date(monthCursor.year, monthCursor.month + delta, 1);
    setMonthCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  const monthTitle = new Date(monthCursor.year, monthCursor.month, 1).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={goBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Retour" style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.text.primary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Toutes les opérations</Text>
          <Text style={styles.subtitle}>Historique complet, détails et journal d'audit</Text>
        </View>
      </View>

      {/* Onglets Opérations / Logs */}
      <View style={styles.tabBar}>
        <Pressable
          onPress={() => setViewTab('OPERATIONS')}
          style={[styles.tabItem, viewTab === 'OPERATIONS' && styles.tabItemOn]}
        >
          <ReceiptText size={16} color={viewTab === 'OPERATIONS' ? colors.primary.DEFAULT : colors.text.secondary} />
          <Text style={[styles.tabText, viewTab === 'OPERATIONS' && styles.tabTextOn]}>
            Opérations ({transactions.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setViewTab('LOGS')}
          style={[styles.tabItem, viewTab === 'LOGS' && styles.tabItemOn]}
        >
          <History size={16} color={viewTab === 'LOGS' ? colors.primary.DEFAULT : colors.text.secondary} />
          <Text style={[styles.tabText, viewTab === 'LOGS' && styles.tabTextOn]}>
            Logs d'audit ({logs.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} />}
        onTouchStart={recordActivity}
      >
        {viewTab === 'OPERATIONS' ? (
          <>
            {/* Recherche */}
            <View style={styles.searchBox}>
              <Search size={16} color={colors.text.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Rechercher motif, catégorie, endroit…"
                placeholderTextColor={colors.text.muted}
                style={styles.searchInput}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <CircleX size={16} color={colors.text.muted} />
                </Pressable>
              ) : null}
            </View>

            {/* Filtre type */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {[
                { k: 'ALL' as const, l: 'Toutes' },
                { k: 'EXPENSE' as const, l: 'Dépenses' },
                { k: 'INCOME' as const, l: 'Entrées' },
                { k: 'TRANSFER' as const, l: 'Virements' },
              ].map((t) => (
                <Pressable
                  key={t.k}
                  onPress={() => setTypeFilter(t.k)}
                  style={[styles.chip, typeFilter === t.k && styles.chipOn]}
                >
                  <Text style={[styles.chipText, typeFilter === t.k && styles.chipTextOn]}>{t.l}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Filtre compte / endroit */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              <Pressable
                onPress={() => setAccountFilter('ALL')}
                style={[styles.chip, accountFilter === 'ALL' && styles.chipOn]}
              >
                <Text style={[styles.chipText, accountFilter === 'ALL' && styles.chipTextOn]}>
                  Tous endroits
                </Text>
              </Pressable>
              {accounts.map((acc) => (
                <Pressable
                  key={acc.id}
                  onPress={() => setAccountFilter(acc.id)}
                  style={[styles.chip, accountFilter === acc.id && styles.chipOn]}
                >
                  <Text style={[styles.chipText, accountFilter === acc.id && styles.chipTextOn]}>
                    {acc.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Filtre date */}
            <View style={styles.dateFilterBox}>
              <View style={styles.dateModesRow}>
                {[
                  { k: 'ALL' as const, l: 'Tout' },
                  { k: 'DAY' as const, l: 'Jour' },
                  { k: 'MONTH' as const, l: 'Mois' },
                  { k: 'RANGE' as const, l: 'Intervalle' },
                ].map((m) => (
                  <Pressable
                    key={m.k}
                    onPress={() => setDateMode(m.k)}
                    style={[styles.dateModeBtn, dateMode === m.k && styles.dateModeBtnOn]}
                  >
                    <Text style={[styles.dateModeText, dateMode === m.k && styles.dateModeTextOn]}>
                      {m.l}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {dateMode === 'DAY' ? (
                <DatePickerField label="" value={dayValue} onChange={setDayValue} compact />
              ) : null}

              {dateMode === 'MONTH' ? (
                <View style={styles.monthRow}>
                  <Pressable onPress={() => stepMonth(-1)} style={styles.monthStep}>
                    <ChevronLeft size={18} color={colors.text.primary} />
                  </Pressable>
                  <Text style={styles.monthText}>
                    {monthTitle.charAt(0).toUpperCase() + monthTitle.slice(1)}
                  </Text>
                  <Pressable onPress={() => stepMonth(1)} style={styles.monthStep}>
                    <ChevronRight size={18} color={colors.text.primary} />
                  </Pressable>
                </View>
              ) : null}

              {dateMode === 'RANGE' ? (
                <View style={{ gap: spacing.xs }}>
                  <DatePickerField label="Du" value={rangeStart} onChange={setRangeStart} compact />
                  <DatePickerField label="Au" value={rangeEnd} onChange={setRangeEnd} compact />
                </View>
              ) : null}
            </View>

            {/* Totaux filtrés */}
            <View style={styles.summaryBar}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Entrées</Text>
                <Text style={[styles.summaryValue, { color: colors.primary.DEFAULT }]}>
                  +{formatFCFA(totals.inc)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Dépenses</Text>
                <Text style={[styles.summaryValue, { color: colors.accent.danger }]}>
                  -{formatFCFA(totals.exp)}
                </Text>
              </View>
            </View>

            {/* Liste */}
            {loading ? (
              <ActivityIndicator color={colors.primary.DEFAULT} style={{ marginTop: spacing.xl }} />
            ) : transactions.length === 0 ? (
              <View style={styles.empty}>
                <ReceiptText size={32} color={colors.text.muted} />
                <Text style={styles.emptyTitle}>Aucune opération trouvée</Text>
                <Text style={styles.emptySub}>Essayez de modifier vos filtres ou la période.</Text>
              </View>
            ) : (
              <View style={styles.listCard}>
                {transactions.map((tx, idx) => {
                  const isExp = tx.type === 'EXPENSE';
                  const isTransfer = tx.type === 'TRANSFER';
                  const color = isTransfer
                    ? colors.text.secondary
                    : isExp
                      ? colors.accent.danger
                      : colors.primary.DEFAULT;
                  const { title: txTitle, kind } = describeTransaction(tx);
                  const brand = tx.account_type ? ACCOUNT_BRAND[tx.account_type] : null;
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => setSelectedTx(tx)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.txRow,
                        idx < transactions.length - 1 && styles.txDivider,
                        pressed && { backgroundColor: colors.surface.muted },
                      ]}
                    >
                      <View
                        style={[
                          styles.txIcon,
                          {
                            backgroundColor: isTransfer
                              ? colors.surface.muted
                              : isExp
                                ? colors.accent.dangerBg
                                : colors.accent.successBg,
                          },
                        ]}
                      >
                        {isTransfer ? (
                          <ArrowLeftRight size={18} color={color} />
                        ) : tx.category_icon ? (
                          <CategoryIcon name={tx.category_icon} size={18} color={color} />
                        ) : isExp ? (
                          <ArrowUpRight size={18} color={color} />
                        ) : (
                          <ArrowDownLeft size={18} color={color} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.txTitle} numberOfLines={1}>
                          {txTitle}
                        </Text>
                        <View style={styles.txMeta}>
                          {brand && tx.account_type ? (
                            <View style={[styles.txPill, { backgroundColor: brand.bg }]}>
                              <Text style={[styles.txPillText, { color: brand.fg }]}>
                                {tx.account_name || ACCOUNT_TYPE_LABELS[tx.account_type]}
                              </Text>
                            </View>
                          ) : null}
                          <Text style={styles.txDate} numberOfLines={1}>
                            {relativeDate(tx.date)}
                          </Text>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end', maxWidth: '40%' }}>
                        <Text style={[styles.txAmount, { color }]} numberOfLines={1}>
                          {isTransfer ? '' : isExp ? '-' : '+'}
                          {formatFCFA(tx.amount)}
                        </Text>
                        {kind ? (
                          <Text style={styles.txKind} numberOfLines={1}>
                            {kind}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        ) : (
          /* Onglet Logs d'audit globaux */
          <View style={{ gap: spacing.sm }}>
            {logs.length === 0 ? (
              <View style={styles.empty}>
                <History size={32} color={colors.text.muted} />
                <Text style={styles.emptyTitle}>Aucun log enregistré</Text>
                <Text style={styles.emptySub}>
                  Toutes les créations et modifications d'opérations apparaissent ici.
                </Text>
              </View>
            ) : (
              logs.map((log) => (
                <Pressable
                  key={log.id}
                  onPress={async () => {
                    const found = await TransactionService.getTransactionById(uid, log.transaction_id);
                    if (found) setSelectedTx(found);
                  }}
                  style={styles.logCard}
                >
                  <View style={styles.logHead}>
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
                        {log.action}
                      </Text>
                    </View>
                    <Text style={styles.logTime}>
                      {new Date(log.modified_at).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                  <Text style={styles.logTxTitle} numberOfLines={1}>
                    {log.tx_notes || log.tx_type || 'Opération'} ·{' '}
                    {log.tx_amount !== undefined && log.tx_amount !== null
                      ? formatFCFA(log.tx_amount)
                      : ''}
                  </Text>
                  {log.reason ? <Text style={styles.logReason}>{log.reason}</Text> : null}
                </Pressable>
              ))
            )}
          </View>
        )}
      </ScrollView>

      <TransactionDetailModal
        visible={!!selectedTx}
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onUpdated={() => loadData()}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surface.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.extrabold, color: colors.primary.dark },
  subtitle: { fontSize: typography.sizes.caption, color: colors.text.secondary },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
    paddingHorizontal: spacing.base,
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabItemOn: { borderBottomColor: colors.primary.DEFAULT },
  tabText: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.secondary },
  tabTextOn: { color: colors.primary.DEFAULT, fontWeight: typography.weights.bold },
  content: { padding: spacing.base, paddingBottom: spacing.xxl, gap: spacing.sm },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: typography.sizes.bodySm, color: colors.text.primary },
  chipsRow: { gap: 6, paddingVertical: 2 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surface.card,
    borderWidth: 1,
    borderColor: colors.surface.border,
  },
  chipOn: { backgroundColor: colors.primary.DEFAULT, borderColor: colors.primary.DEFAULT },
  chipText: { fontSize: typography.sizes.caption, fontWeight: typography.weights.semibold, color: colors.text.secondary },
  chipTextOn: { color: colors.text.inverted },
  dateFilterBox: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  dateModesRow: { flexDirection: 'row', gap: 6 },
  dateModeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: colors.surface.muted,
  },
  dateModeBtnOn: { backgroundColor: colors.primary.DEFAULT },
  dateModeText: { fontSize: typography.sizes.caption, fontWeight: typography.weights.semibold, color: colors.text.secondary },
  dateModeTextOn: { color: colors.text.inverted },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthStep: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.brands.waveBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: { fontSize: typography.sizes.body, fontWeight: typography.weights.bold, color: colors.text.primary },
  summaryBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.md,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryLabel: { fontSize: typography.sizes.caption, color: colors.text.secondary },
  summaryValue: { fontSize: typography.sizes.body, fontWeight: typography.weights.extrabold, marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: colors.surface.border },
  listCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    overflow: 'hidden',
  },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  txDivider: { borderBottomWidth: 1, borderBottomColor: colors.surface.border },
  txIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.primary },
  txMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  txPill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radii.sm },
  txPillText: { fontSize: 10, fontWeight: typography.weights.bold },
  txDate: { fontSize: typography.sizes.caption, color: colors.text.secondary, flexShrink: 1 },
  txAmount: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.bold },
  txKind: { fontSize: typography.sizes.caption, color: colors.text.secondary, marginTop: 2 },
  empty: {
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.xl,
  },
  emptyTitle: { fontSize: typography.sizes.body, fontWeight: typography.weights.bold, color: colors.text.primary },
  emptySub: { fontSize: typography.sizes.bodySm, color: colors.text.secondary, textAlign: 'center' },
  logCard: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.md,
    gap: 4,
  },
  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logBadge: { backgroundColor: colors.primary.subtle, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radii.sm },
  logBadgeUpdate: { backgroundColor: colors.accent.warningBg },
  logBadgeText: { fontSize: 10, fontWeight: typography.weights.bold, color: colors.primary.DEFAULT },
  logTime: { fontSize: typography.sizes.caption, color: colors.text.secondary },
  logTxTitle: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.bold, color: colors.text.primary },
  logReason: { fontSize: typography.sizes.caption, color: colors.text.secondary },
});
