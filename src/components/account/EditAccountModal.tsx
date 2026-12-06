/**
 * Modale de modification d'un compte — GERETOU
 * Permet de modifier le nom, l'opérateur et le type, ainsi que le solde initial
 * sous condition stricte qu'aucune opération n'ait encore été enregistrée sur ce compte.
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
import { X, Check, TriangleAlert, Lock, Wallet, PiggyBank, Info } from 'lucide-react-native';
import { useWalletStore } from '../../store/useWalletStore';
import { useAuthStore } from '../../store/useAuthStore';
import { showToast } from '../../store/useToastStore';
import { parseAmountInput, formatAmountInput } from '../transaction/amountFormat';
import { ACCOUNT_TYPE_LABELS } from '../../services/dashboard/dashboardData';
import { ACCOUNT_BRAND } from '../../theme/brand';
import type { AccountConditions } from '../../services/account/accountCore';
import { Account, AccountSubType, AccountType } from '../../types/database';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';
import { colors, radii, spacing, typography } from '../../theme/tokens';

const TYPES: AccountType[] = ['WAVE', 'MOMO', 'ORANGE', 'BANK', 'CASH'];
const KINDS: { value: AccountSubType; label: string; Icon: typeof Wallet }[] = [
  { value: 'MAIN', label: 'Compte courant', Icon: Wallet },
  { value: 'VAULT', label: 'Coffre', Icon: Lock },
  { value: 'SAVINGS', label: 'Épargne', Icon: PiggyBank },
];

interface EditAccountModalProps {
  visible: boolean;
  account: Account | null;
  onClose: () => void;
}

export const EditAccountModal: React.FC<EditAccountModalProps> = ({ visible, account, onClose }) => {
  const keyboardHeight = useKeyboardHeight();
  const { currentUser, recordActivity } = useAuthStore();
  const { inspectConditions, updateAccount, isLoading } = useWalletStore();

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('WAVE');
  const [subType, setSubType] = useState<AccountSubType>('MAIN');
  const [balance, setBalance] = useState(0);
  const [conditions, setConditions] = useState<AccountConditions | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !account || !currentUser) return;
    setName(account.name);
    setType(account.type === 'VAULT' ? 'CASH' : account.type);
    setSubType(account.sub_type);
    setBalance(Math.round(account.balance));
    setError(null);
    inspectConditions(currentUser.id, account.id)
      .then(setConditions)
      .catch(() => setConditions(null));
  }, [visible, account?.id]);

  if (!account) return null;

  const canEditBalance = conditions?.canModifyBalanceDirectly ?? false;

  const submit = async () => {
    if (!currentUser) return;
    recordActivity();
    setError(null);
    const err = await updateAccount(currentUser.id, account.id, {
      name,
      type,
      subType,
      balance: canEditBalance ? balance : undefined,
    });
    if (err) {
      setError(err);
      return;
    }
    showToast({ kind: 'success', title: 'Compte modifié', message: `« ${name.trim()} » mis à jour.` });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={[styles.backdrop, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
          <View style={[styles.sheet, keyboardHeight > 0 && { maxHeight: '95%' }]}>
            <View style={styles.header}>
              <Text style={styles.title}>Modifier le compte</Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fermer">
                <X size={22} color={colors.text.primary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Nom du compte</Text>
              <TextInput
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  setError(null);
                }}
                maxLength={40}
                style={styles.input}
              />

              <Text style={styles.label}>Opérateur</Text>
              <View style={styles.wrap}>
                {TYPES.map((t) => {
                  const on = t === type;
                  const brand = ACCOUNT_BRAND[t];
                  return (
                    <Pressable
                      key={t}
                      onPress={() => setType(t)}
                      style={[
                        styles.chip,
                        { backgroundColor: on ? brand.bg : colors.surface.card },
                        on && { borderColor: brand.fg, borderWidth: 2 },
                      ]}
                    >
                      <Text style={[styles.chipText, on && { color: brand.fg, fontWeight: typography.weights.bold }]}>
                        {ACCOUNT_TYPE_LABELS[t]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Nature du compte</Text>
              <View style={styles.kinds}>
                {KINDS.map(({ value, label, Icon }) => {
                  const on = value === subType;
                  return (
                    <Pressable
                      key={value}
                      onPress={() => setSubType(value)}
                      style={[styles.kind, on && styles.kindOn]}
                    >
                      <Icon size={18} color={on ? colors.primary.DEFAULT : colors.text.secondary} />
                      <Text style={[styles.kindLabel, on && { color: colors.primary.DEFAULT }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Solde du compte</Text>
              {canEditBalance ? (
                <>
                  <View style={styles.amountRow}>
                    <TextInput
                      value={formatAmountInput(balance)}
                      onChangeText={(t) => setBalance(parseAmountInput(t))}
                      keyboardType="number-pad"
                      style={[styles.input, { flex: 1 }]}
                    />
                    <Text style={styles.unit}>FCFA</Text>
                  </View>
                  <Text style={styles.hint}>
                    Modifiable car aucune opération n'est encore liée à ce compte.
                  </Text>
                </>
              ) : (
                <View style={styles.lockedBox}>
                  <Info size={16} color={colors.primary.DEFAULT} />
                  <Text style={styles.lockedText}>
                    Solde verrouillé ({conditions?.transactionCount ?? 0} opération(s) liée(s)). Utilisez Entrée, Dépense ou Virement pour ajuster le solde sans casser les comptes.
                  </Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.footer}>
              {error ? (
                <View style={styles.error} accessibilityRole="alert">
                  <TriangleAlert size={16} color={colors.accent.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}
              <Pressable
                onPress={submit}
                disabled={isLoading}
                style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
              >
                {isLoading ? <ActivityIndicator color={colors.text.inverted} /> : <Check size={18} color={colors.text.inverted} />}
                <Text style={styles.ctaText}>Enregistrer les modifications</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '90%', backgroundColor: colors.surface.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.base,
    backgroundColor: colors.surface.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface.border,
  },
  title: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, color: colors.text.primary },
  content: { padding: spacing.base, gap: spacing.sm },
  label: { marginTop: spacing.xs, fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.primary },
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.full, borderWidth: 1, borderColor: colors.surface.border },
  chipText: { fontSize: typography.sizes.bodySm, color: colors.text.primary },
  kinds: { flexDirection: 'row', gap: spacing.sm },
  kind: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    padding: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surface.border,
    backgroundColor: colors.surface.card,
  },
  kindOn: { borderWidth: 2, borderColor: colors.primary.DEFAULT, backgroundColor: colors.primary.subtle },
  kindLabel: { fontSize: typography.sizes.caption, fontWeight: typography.weights.bold, color: colors.text.primary, textAlign: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  unit: { fontSize: typography.sizes.body, fontWeight: typography.weights.semibold, color: colors.text.secondary },
  hint: { fontSize: typography.sizes.caption, color: colors.text.secondary },
  lockedBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.primary.subtle,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  lockedText: { flex: 1, fontSize: typography.sizes.caption, lineHeight: 18, color: colors.primary.dark },
  footer: { padding: spacing.base, backgroundColor: colors.surface.card, borderTopWidth: 1, borderTopColor: colors.surface.border },
  error: {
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
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 52,
    borderRadius: radii.lg,
    backgroundColor: colors.primary.DEFAULT,
  },
  ctaText: { color: colors.text.inverted, fontSize: typography.sizes.body, fontWeight: typography.weights.bold },
});
