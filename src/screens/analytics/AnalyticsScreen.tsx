/**
 * Écran Analyses & Graphiques Financiers — GERETOU
 * Maquette Stitch « GERETOU - Analyses & Graphiques Financiers »
 * Bilan financier automatique, graphiques d'évolution, donut de catégories et diagnostic local.
 */

import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  Pressable,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import {
  ArrowLeft,
  TrendingUp,
  ArrowDown,
  ArrowUp,
  Lightbulb,
  Sparkles,
  ShieldCheck,
  ChartPie,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
} from 'lucide-react-native';
import { useAuthStore } from '../../store/useAuthStore';
import { useNavStore } from '../../store/useNavStore';
import { getDatabase } from '../../services/db/database';
import {
  AnalyticsPeriod,
  formatISODate,
} from '../../services/analytics/analyticsCore';
import {
  AnalyticsReport,
  fetchAnalyticsReport,
} from '../../services/analytics/analyticsRepo';
import { BarChart } from '../../components/analytics/BarChart';
import { DonutChart } from '../../components/analytics/DonutChart';
import { DatePickerField } from '../../components/common/DatePickerField';
import { CategoryIcon } from '../../components/common/AppIcons';
import { colors, radii, spacing, typography, formatFCFA } from '../../theme/tokens';

const PERIODS: { key: AnalyticsPeriod; label: string }[] = [
  { key: 'DAY', label: 'Jour' },
  { key: '7D', label: '7 Jours' },
  { key: 'MONTH', label: 'Mois' },
  { key: 'YEAR', label: 'Année' },
  { key: 'CUSTOM', label: 'Intervalle' },
];

export const AnalyticsScreen: React.FC = () => {
  const { currentUser, recordActivity } = useAuthStore();
  const { goBack, navigate } = useNavStore();

  const [period, setPeriod] = useState<AnalyticsPeriod>('MONTH');
  const [dayValue, setDayValue] = useState(() => formatISODate(new Date()));
  const [monthRef, setMonthRef] = useState(() => new Date());
  const [rangeStart, setRangeStart] = useState(() => {
    const n = new Date();
    return formatISODate(new Date(n.getFullYear(), n.getMonth(), 1));
  });
  const [rangeEnd, setRangeEnd] = useState(() => formatISODate(new Date()));
  const [breakdownMode, setBreakdownMode] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const uid = currentUser?.id ?? '';

  const loadData = async () => {
    if (!uid) return;
    setIsLoading(true);
    try {
      const rawDb = await getDatabase();
      const adapter = {
        all: <T,>(sql: string, p: unknown[] = []) => rawDb.getAllAsync<T>(sql, p as never[]),
        get: <T,>(sql: string, p: unknown[] = []) => rawDb.getFirstAsync<T>(sql, p as never[]),
        run: async (sql: string, p: unknown[] = []) => {
          await rawDb.runAsync(sql, p as never[]);
        },
      };
      const customRange =
        period === 'DAY'
          ? { startDate: dayValue, endDate: dayValue }
          : period === 'CUSTOM'
            ? { startDate: rangeStart, endDate: rangeEnd }
            : undefined;
      const rep = await fetchAnalyticsReport(adapter, uid, period, monthRef, customRange);
      setReport(rep);
    } catch (e) {
      console.error('[GERETOU] Erreur chargement analyses:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [uid, period, dayValue, monthRef, rangeStart, rangeEnd]);

  const stepMonth = (delta: number) => {
    setMonthRef((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const summary = report?.summary;
  const diagnostic = report?.diagnostic;

  const netSavings = summary?.netSavings ?? 0;
  const isPositive = netSavings >= 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* En-tête */}
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Retour"
          style={styles.backBtn}
        >
          <ArrowLeft size={22} color={colors.text.primary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Analyses & Bilan</Text>
          <Text style={styles.subtitle}>Bilan financier automatique & prévisions</Text>
        </View>
        <View style={styles.certifiedBadge}>
          <ShieldCheck size={14} color={colors.primary.DEFAULT} />
          <Text style={styles.certifiedText}>100% Local</Text>
        </View>
      </View>

      {/* Sélecteur de période */}
      <View style={styles.periodRow}>
        {PERIODS.map((p) => {
          const on = period === p.key;
          return (
            <Pressable
              key={p.key}
              onPress={() => {
                setPeriod(p.key);
                recordActivity();
              }}
              style={[styles.periodBtn, on && styles.periodBtnOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.periodText, on && styles.periodTextOn]}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {period === 'DAY' ? (
        <View style={styles.subFilterBox}>
          <DatePickerField label="Date sélectionnée" value={dayValue} onChange={setDayValue} compact />
        </View>
      ) : period === 'MONTH' ? (
        <View style={styles.subFilterBox}>
          <View style={styles.monthRow}>
            <Pressable onPress={() => stepMonth(-1)} style={styles.monthBtn}>
              <ChevronLeft size={18} color={colors.text.primary} />
            </Pressable>
            <Text style={styles.monthLabel}>
              {monthRef.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }).replace(/^\w/, (c) => c.toUpperCase())}
            </Text>
            <Pressable onPress={() => stepMonth(1)} style={styles.monthBtn}>
              <ChevronRight size={18} color={colors.text.primary} />
            </Pressable>
          </View>
        </View>
      ) : period === 'CUSTOM' ? (
        <View style={styles.subFilterBox}>
          <DatePickerField label="Date de début" value={rangeStart} onChange={setRangeStart} compact />
          <DatePickerField label="Date de fin" value={rangeEnd} onChange={setRangeEnd} compact />
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => {
              recordActivity();
              loadData();
            }}
          />
        }
        onTouchStart={recordActivity}
      >
        {isLoading && !report ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary.DEFAULT} />
            <Text style={styles.loadingText}>Calcul du bilan financier…</Text>
          </View>
        ) : summary ? (
          <>
            {/* HERO CARD : BILAN NET */}
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <View style={styles.inline}>
                  <Calendar size={14} color={colors.primary.container} />
                  <Text style={styles.heroPeriodLabel}>
                    BILAN · {summary.periodLabel.toUpperCase()}
                  </Text>
                </View>
                <View
                  style={[
                    styles.heroTag,
                    !isPositive && {
                      backgroundColor: colors.accent.dangerBg,
                      borderColor: colors.accent.dangerBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.heroTagText,
                      !isPositive && { color: colors.accent.danger },
                    ]}
                  >
                    {isPositive ? 'Épargne conservée' : 'Déficit de période'}
                  </Text>
                </View>
              </View>

              <Text
                style={[
                  styles.heroAmount,
                  !isPositive && { color: colors.accent.dangerBorder },
                ]}
              >
                {isPositive ? '+' : ''}
                {formatFCFA(netSavings).replace(' FCFA', '')}
                <Text style={styles.heroUnit}> FCFA</Text>
              </Text>

              <View style={styles.savingsPill}>
                <TrendingUp size={14} color={colors.primary.DEFAULT} />
                <Text style={styles.savingsPillText}>
                  Taux d'épargne :{' '}
                  <Text style={{ fontWeight: typography.weights.extrabold }}>
                    {summary.savingsRate} %
                  </Text>{' '}
                  des revenus
                </Text>
              </View>

              {/* Split Revenus / Dépenses */}
              <View style={styles.heroSplit}>
                <View style={styles.splitBox}>
                  <View style={styles.splitHead}>
                    <Text style={styles.splitLabel}>Revenus encaissés</Text>
                    <ArrowDown size={14} color={colors.primary.container} />
                  </View>
                  <Text style={styles.splitAmount}>
                    +{formatFCFA(summary.incomeTotal).replace(' FCFA', '')}{' '}
                    <Text style={styles.splitUnit}>F</Text>
                  </Text>
                </View>

                <View style={styles.splitBox}>
                  <View style={styles.splitHead}>
                    <Text style={styles.splitLabel}>Dépenses réelles</Text>
                    <ArrowUp size={14} color={colors.accent.warning} />
                  </View>
                  <Text style={[styles.splitAmount, { color: colors.accent.warning }]}>
                    -{formatFCFA(summary.expenseTotal).replace(' FCFA', '')}{' '}
                    <Text style={styles.splitUnit}>F</Text>
                  </Text>
                </View>
              </View>
            </View>

            {/* SECTION 1 : ÉVOLUTION DANS LE TEMPS */}
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Évolution des dépenses</Text>
                <Text style={styles.sectionSubtitle}>
                  Moyenne journalière :{' '}
                  <Text style={{ fontWeight: typography.weights.bold, color: colors.primary.DEFAULT }}>
                    {formatFCFA(summary.dailyAverage)} / jour
                  </Text>
                </Text>
              </View>
            </View>

            <BarChart
              data={summary.timeline}
              dailyAverage={summary.dailyAverage}
              height={190}
            />

            {/* SECTION 2 : RÉPARTITION PAR CATÉGORIE */}
            <View style={[styles.sectionHeader, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
              <View>
                <Text style={styles.sectionTitle}>Répartition par Catégorie</Text>
                <Text style={styles.sectionSubtitle}>
                  {breakdownMode === 'EXPENSE'
                    ? `Total dépensé : ${formatFCFA(summary.expenseTotal)}`
                    : `Total encaissé : ${formatFCFA(summary.incomeTotal)}`}
                </Text>
              </View>
              <View style={styles.modeToggle}>
                <Pressable
                  onPress={() => setBreakdownMode('EXPENSE')}
                  style={[styles.modeBtn, breakdownMode === 'EXPENSE' && styles.modeBtnOn]}
                >
                  <Text style={[styles.modeText, breakdownMode === 'EXPENSE' && styles.modeTextOn]}>Dépenses</Text>
                </Pressable>
                <Pressable
                  onPress={() => setBreakdownMode('INCOME')}
                  style={[styles.modeBtn, breakdownMode === 'INCOME' && styles.modeBtnOn]}
                >
                  <Text style={[styles.modeText, breakdownMode === 'INCOME' && styles.modeTextOn]}>Entrées</Text>
                </Pressable>
              </View>
            </View>

            {(() => {
              const activeCats = breakdownMode === 'EXPENSE' ? summary.categories : summary.incomeCategories;
              const activeTotal = breakdownMode === 'EXPENSE' ? summary.expenseTotal : summary.incomeTotal;
              const topCat = activeCats[0] ?? null;
              return (
                <>
                  <View style={styles.donutCard}>
                    <DonutChart
                      categories={activeCats}
                      totalAmount={activeTotal}
                      size={180}
                    />

                    {topCat ? (
                      <View style={styles.topCatBox}>
                        <View style={styles.inline}>
                          <ChartPie size={16} color={colors.primary.DEFAULT} />
                          <Text style={styles.topCatBadge}>Poste n°1</Text>
                        </View>
                        <Text style={styles.topCatName}>{topCat.categoryName}</Text>
                        <Text style={styles.topCatValue}>
                          {formatFCFA(topCat.amount)} ·{' '}
                          <Text style={{ color: colors.primary.DEFAULT }}>{topCat.percentage}%</Text>
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.categoriesList}>
                    {activeCats.length === 0 ? (
                      <Text style={{ fontSize: typography.sizes.bodySm, color: colors.text.secondary, textAlign: 'center' }}>
                        Aucune opération sur cette période.
                      </Text>
                    ) : (
                      activeCats.map((c) => (
                        <View key={c.categoryId} style={styles.categoryItem}>
                          <View style={styles.catLeft}>
                            <View style={[styles.catIconWrap, { backgroundColor: c.color + '20' }]}>
                              <CategoryIcon name={c.icon} color={c.color} size={18} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <View style={styles.catNameRow}>
                                <Text style={styles.catName}>{c.categoryName}</Text>
                                <Text style={styles.catAmount}>{formatFCFA(c.amount)}</Text>
                              </View>
                              <View style={styles.catProgressTrack}>
                                <View
                                  style={[
                                    styles.catProgressBar,
                                    {
                                      width: `${Math.max(4, c.percentage)}%`,
                                      backgroundColor: c.color || colors.primary.DEFAULT,
                                    },
                                  ]}
                                />
                              </View>
                              <Text style={styles.catPct}>
                                {c.percentage}% des {breakdownMode === 'EXPENSE' ? 'sorties' : 'entrées'}
                              </Text>
                            </View>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                </>
              );
            })()}

            <Pressable onPress={() => navigate('OPERATIONS')} style={styles.viewOpsBtn}>
              <ReceiptText size={16} color={colors.primary.DEFAULT} />
              <Text style={styles.viewOpsText}>
                Voir toutes les opérations ({summary.txCount})
              </Text>
              <ChevronRight size={16} color={colors.primary.DEFAULT} />
            </Pressable>

            {/* SECTION 3 : DIAGNOSTIC INTELLIGENT GERETOU */}
            {diagnostic ? (
              <View
                style={[
                  styles.diagCard,
                  diagnostic.tone === 'alert' && styles.diagCardAlert,
                  diagnostic.tone === 'warning' && styles.diagCardWarning,
                  diagnostic.tone === 'excellent' && styles.diagCardExcellent,
                ]}
              >
                <View style={styles.diagHead}>
                  <View style={styles.inline}>
                    <Lightbulb size={18} color={colors.primary.dark} />
                    <Text style={styles.diagHeadLabel}>DIAGNOSTIC GERETOU · IA LOCALE</Text>
                  </View>
                  <Sparkles size={16} color={colors.primary.DEFAULT} />
                </View>

                <Text style={styles.diagTitle}>{diagnostic.headline}</Text>
                <Text style={styles.diagSummary}>{diagnostic.summaryText}</Text>

                <View style={styles.diagTipBox}>
                  <Text style={styles.diagTip}>{diagnostic.actionableTip}</Text>
                </View>
              </View>
            ) : null}

            {/* Mention de souveraineté des données */}
            <View style={styles.privacyBox}>
              <ShieldCheck size={16} color={colors.text.muted} />
              <Text style={styles.privacyText}>
                Tous les agrégats sont calculés instantanément et localement en SQLite. Vos données ne transitent par aucun serveur externe.
              </Text>
            </View>
          </>
        ) : null}
      </ScrollView>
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
    width: 40,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: typography.sizes.title,
    fontWeight: typography.weights.extrabold,
    color: colors.primary.dark,
  },
  subtitle: {
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
  },
  certifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary.subtle,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  certifiedText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.bold,
    color: colors.primary.DEFAULT,
  },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface.card,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    alignItems: 'center',
    backgroundColor: colors.surface.muted,
  },
  periodBtnOn: {
    backgroundColor: colors.primary.DEFAULT,
  },
  periodText: {
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
    fontWeight: typography.weights.medium,
  },
  periodTextOn: {
    color: colors.text.inverted,
    fontWeight: typography.weights.bold,
  },
  subFilterBox: {
    backgroundColor: colors.surface.card,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    backgroundColor: colors.brands.waveBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontSize: typography.sizes.body, fontWeight: typography.weights.bold, color: colors.text.primary },
  modeToggle: { flexDirection: 'row', backgroundColor: colors.surface.muted, borderRadius: radii.md, padding: 2 },
  modeBtn: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radii.sm },
  modeBtnOn: { backgroundColor: colors.primary.DEFAULT },
  modeText: { fontSize: typography.sizes.caption, color: colors.text.secondary, fontWeight: typography.weights.semibold },
  modeTextOn: { color: colors.text.inverted },
  viewOpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary.subtle,
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
  },
  viewOpsText: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.bold, color: colors.primary.DEFAULT },
  content: {
    padding: spacing.base,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  loadingContainer: {
    padding: spacing.xxl,
    alignItems: 'center',
    gap: spacing.md,
  },
  loadingText: {
    fontSize: typography.sizes.body,
    color: colors.text.secondary,
  },
  hero: {
    backgroundColor: colors.primary.DEFAULT,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroPeriodLabel: {
    fontSize: typography.sizes.caption,
    letterSpacing: 1,
    color: colors.primary.container,
    fontWeight: typography.weights.semibold,
  },
  heroTag: {
    borderWidth: 1,
    borderColor: colors.primary.light,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  heroTagText: {
    fontSize: typography.sizes.caption,
    color: colors.primary.container,
    fontWeight: typography.weights.semibold,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: typography.weights.extrabold,
    color: colors.text.inverted,
  },
  heroUnit: {
    fontSize: typography.sizes.title,
    fontWeight: typography.weights.medium,
    color: colors.primary.container,
  },
  savingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary.container,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  savingsPillText: {
    fontSize: typography.sizes.caption,
    color: colors.primary.dark,
    fontWeight: typography.weights.medium,
  },
  heroSplit: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  splitBox: {
    flex: 1,
    backgroundColor: colors.primary.dark,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.primary.light,
  },
  splitHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  splitLabel: {
    fontSize: typography.sizes.caption,
    color: colors.primary.container,
    flexShrink: 1,
  },
  splitAmount: {
    marginTop: 4,
    fontSize: typography.sizes.subtitle,
    fontWeight: typography.weights.bold,
    color: colors.text.inverted,
  },
  splitUnit: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.medium,
  },
  sectionHeader: {
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.sizes.title,
    fontWeight: typography.weights.bold,
    color: colors.primary.dark,
  },
  sectionSubtitle: {
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
    marginTop: 2,
  },
  donutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    gap: spacing.md,
  },
  topCatBox: {
    flex: 1,
    gap: 4,
  },
  topCatBadge: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.bold,
    color: colors.primary.DEFAULT,
  },
  topCatName: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.text.primary,
  },
  topCatValue: {
    fontSize: typography.sizes.bodySm,
    color: colors.text.secondary,
    fontWeight: typography.weights.medium,
  },
  categoriesList: {
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  categoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  catLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  catIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catName: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.bold,
    color: colors.text.primary,
  },
  catAmount: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.extrabold,
    color: colors.text.primary,
  },
  catProgressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surface.muted,
    marginVertical: 4,
    overflow: 'hidden',
  },
  catProgressBar: {
    height: 6,
    borderRadius: 3,
  },
  catPct: {
    fontSize: typography.sizes.caption,
    color: colors.text.secondary,
  },
  diagCard: {
    backgroundColor: colors.primary.subtle,
    borderRadius: radii.xl,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.primary.container,
    gap: spacing.sm,
  },
  diagCardAlert: {
    backgroundColor: colors.accent.dangerBg,
    borderColor: colors.accent.dangerBorder,
  },
  diagCardWarning: {
    backgroundColor: colors.accent.warningBg,
    borderColor: colors.accent.warningBorder,
  },
  diagCardExcellent: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  diagHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diagHeadLabel: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.bold,
    color: colors.primary.dark,
    letterSpacing: 0.5,
  },
  diagTitle: {
    fontSize: typography.sizes.subtitle,
    fontWeight: typography.weights.bold,
    color: colors.text.primary,
  },
  diagSummary: {
    fontSize: typography.sizes.bodySm,
    lineHeight: 20,
    color: colors.text.primary,
  },
  diagTipBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginTop: 2,
  },
  diagTip: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.primary.dark,
    lineHeight: 18,
  },
  privacyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.sm,
    marginTop: spacing.xs,
  },
  privacyText: {
    flex: 1,
    fontSize: typography.sizes.caption,
    color: colors.text.muted,
    lineHeight: 16,
  },
});
