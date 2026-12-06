/**
 * Aperçu des 3 propositions de logo GERETOU — rendu vectoriel natif via react-native-svg.
 */

import React, { useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Rect, Defs, LinearGradient, Stop } from 'react-native-svg';
import { X, Check } from 'lucide-react-native';
import { colors, radii, spacing, typography } from '../../theme/tokens';

export type LogoConceptId = 'coffre' | 'portefeuille' | 'embleme';

const CONCEPTS: {
  id: LogoConceptId;
  title: string;
  subtitle: string;
  rationale: string;
  palette: string[];
}[] = [
  {
    id: 'coffre',
    title: '1. Coffre Souverain & Croissance',
    subtitle: 'Écusson vert forêt · Flèche montante · Point or',
    rationale: 'Symbolise la sécurité hors-ligne du coffre et la croissance de votre épargne.',
    palette: ['#0B4F3A', '#10B981', '#F59E0B'],
  },
  {
    id: 'portefeuille',
    title: '2. Portefeuille Unifié & Flux',
    subtitle: 'Portefeuille moderne · Fermoir or · Lettre G fluide',
    rationale: 'Met en avant vos comptes séparés (Wave, MoMo, Caisses) et le contrôle des flux.',
    palette: ['#059669', '#0B4F3A', '#F59E0B'],
  },
  {
    id: 'embleme',
    title: '3. Emblème Foyer & Boussole',
    subtitle: 'Toit familial · Monogramme G · Étoile dorée',
    rationale: 'Épure chaleureuse dédiée à la gestion domestique, au budget et à la sérénité.',
    palette: ['#ECFDF5', '#0B4F3A', '#F59E0B'],
  },
];

export const LogoSvgPreview: React.FC<{ id: LogoConceptId; size?: number }> = ({ id, size = 84 }) => {
  if (id === 'coffre') {
    return (
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <LinearGradient id="g1bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#0B4F3A" />
            <Stop offset="100%" stopColor="#063527" />
          </LinearGradient>
        </Defs>
        <Path d="M100 14 L172 38 V98 C172 142 141 172 100 186 C59 172 28 142 28 98 V38 Z" fill="url(#g1bg)" />
        <Path d="M100 24 L162 45 V98 C162 135 135 162 100 175 C65 162 38 135 38 98 V45 Z" fill="none" stroke="#10B981" strokeOpacity={0.35} strokeWidth={2} />
        <Path d="M134 74 A42 42 0 1 0 138 118 H104" fill="none" stroke="#FFFFFF" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M104 102 L138 102 L138 132" fill="none" stroke="#34D399" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={144} cy={56} r={10} fill="#F59E0B" />
      </Svg>
    );
  }
  if (id === 'portefeuille') {
    return (
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <LinearGradient id="g2bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#059669" />
            <Stop offset="100%" stopColor="#0B4F3A" />
          </LinearGradient>
        </Defs>
        <Rect x={20} y={20} width={160} height={160} rx={40} fill="url(#g2bg)" />
        <Rect x={44} y={56} width={112} height={88} rx={22} fill="#FFFFFF" fillOpacity={0.14} stroke="#D1FAE5" strokeWidth={4} />
        <Path d="M130 82 C118 68 82 68 68 88 C56 106 66 130 96 132 C118 133 132 122 134 106 H102" fill="none" stroke="#FFFFFF" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
        <Rect x={118} y={92} width={38} height={24} rx={12} fill="#F59E0B" />
        <Circle cx={131} cy={104} r={5} fill="#0B4F3A" />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Circle cx={100} cy={100} r={84} fill="#ECFDF5" stroke="#0B4F3A" strokeWidth={8} />
      <Path d="M62 66 L100 38 L138 66" fill="none" stroke="#10B981" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M132 88 A36 36 0 1 0 132 128 V112 H102" fill="none" stroke="#0B4F3A" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M148 54 L152 64 L162 68 L152 72 L148 82 L144 72 L134 68 L144 64 Z" fill="#F59E0B" />
    </Svg>
  );
};

interface LogoProposalsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const LogoProposalsModal: React.FC<LogoProposalsModalProps> = ({ visible, onClose }) => {
  const [selected, setSelected] = useState<LogoConceptId>('coffre');

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>3 Propositions de Logo GERETOU</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fermer">
              <X size={22} color={colors.text.primary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {CONCEPTS.map((c) => {
              const on = selected === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setSelected(c.id)}
                  style={[styles.card, on && styles.cardOn]}
                >
                  <LogoSvgPreview id={c.id} size={82} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle}>{c.title}</Text>
                      {on ? (
                        <View style={styles.check}>
                          <Check size={12} color={colors.text.inverted} strokeWidth={3} />
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.cardSub}>{c.subtitle}</Text>
                    <Text style={styles.cardDesc}>{c.rationale}</Text>
                    <View style={styles.paletteRow}>
                      {c.palette.map((hex) => (
                        <View key={hex} style={[styles.swatch, { backgroundColor: hex }]} />
                      ))}
                    </View>
                  </View>
                </Pressable>
              );
            })}
            <Text style={styles.note}>
              Les fichiers vectoriels SVG complets (icône + bannière horizontale) sont disponibles dans assets/logos/.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', backgroundColor: colors.surface.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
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
  content: { padding: spacing.base, gap: spacing.md, paddingBottom: spacing.xl },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surface.border,
    padding: spacing.base,
  },
  cardOn: { borderWidth: 2, borderColor: colors.primary.DEFAULT, backgroundColor: colors.primary.subtle },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  cardTitle: { flex: 1, fontSize: typography.sizes.body, fontWeight: typography.weights.bold, color: colors.text.primary },
  check: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary.DEFAULT, alignItems: 'center', justifyContent: 'center' },
  cardSub: { fontSize: typography.sizes.caption, fontWeight: typography.weights.semibold, color: colors.primary.DEFAULT },
  cardDesc: { fontSize: typography.sizes.caption, color: colors.text.secondary, lineHeight: 17 },
  paletteRow: { flexDirection: 'row', gap: 6, marginTop: 2 },
  swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.surface.border },
  note: { fontSize: typography.sizes.caption, color: colors.text.secondary, textAlign: 'center', paddingHorizontal: spacing.sm },
});
