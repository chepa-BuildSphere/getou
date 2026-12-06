/**
 * Grille des catégories + création / modification / suppression — GERETOU
 * Format compact (icônes et tuiles réduites) avec choix d'icônes étendu et palette de couleurs.
 */

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, ScrollView } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CircleCheck, CirclePlus, Pencil, Trash2, Settings2, Check } from 'lucide-react-native';
import { CategoryIcon, CATEGORY_ICON_CHOICES, CATEGORY_COLOR_CHOICES } from '../common/AppIcons';
import { Category } from '../../types/database';
import { categoryDisplay } from '../../services/transaction/labels';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { colors, radii, spacing, typography } from '../../theme/tokens';

interface CategoryGridProps {
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  onAddCategory: (name: string, icon: string, color: string) => Promise<boolean>;
  onEditCategory?: (categoryId: string, name: string, icon: string, color: string) => Promise<string | null>;
  onDeleteCategory?: (categoryId: string) => Promise<string | null>;
  label?: string;
}

/** Fond pâle dérivé de la couleur de la catégorie (#RRGGBB → rgba 12 %). */
function tint(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return colors.surface.muted;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.12)`;
}

export const CategoryGrid: React.FC<CategoryGridProps> = ({
  categories,
  selectedCategoryId,
  onSelectCategory,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  label = 'Catégorie',
}) => {
  const [manageMode, setManageMode] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<string>('tag');
  const [selectedColor, setSelectedColor] = useState<string>(CATEGORY_COLOR_CHOICES[0]);
  const [loading, setLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canManage = !!(onEditCategory || onDeleteCategory);

  const select = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    onSelectCategory(id);
  };

  const openCreate = () => {
    setEditingCat(null);
    setCatName('');
    setSelectedIcon('tag');
    setSelectedColor(CATEGORY_COLOR_CHOICES[0]);
    setModalError(null);
    setModalVisible(true);
  };

  const openEdit = (cat: Category) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setSelectedIcon(cat.icon || 'tag');
    setSelectedColor(cat.color || CATEGORY_COLOR_CHOICES[0]);
    setModalError(null);
    setModalVisible(true);
  };

  const closeModal = () => {
    setModalVisible(false);
    setModalError(null);
    setEditingCat(null);
  };

  const submitModal = async () => {
    const name = catName.trim();
    if (name.length < 2) return setModalError('Donnez un nom (2 caractères minimum).');
    const duplicate = categories.some(
      (c) => c.id !== editingCat?.id && c.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) return setModalError('Cette catégorie existe déjà.');

    setLoading(true);
    if (editingCat && onEditCategory) {
      const err = await onEditCategory(editingCat.id, name, selectedIcon, selectedColor);
      setLoading(false);
      if (err) return setModalError(err);
      closeModal();
      return;
    }

    const ok = await onAddCategory(name, selectedIcon, selectedColor);
    setLoading(false);
    if (!ok) return setModalError('Impossible de créer la catégorie. Réessayez.');
    closeModal();
  };

  const handleDelete = async (cat: Category) => {
    if (!onDeleteCategory) return;
    if (confirmDeleteId !== cat.id) {
      setConfirmDeleteId(cat.id);
      return;
    }
    const err = await onDeleteCategory(cat.id);
    setConfirmDeleteId(null);
    if (err) setModalError(err);
  };

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.label}>{label}</Text>
        {canManage ? (
          <Pressable
            onPress={() => {
              setManageMode((m) => !m);
              setConfirmDeleteId(null);
            }}
            hitSlop={8}
            accessibilityRole="button"
            style={[styles.manageBtn, manageMode && styles.manageBtnOn]}
          >
            {manageMode ? (
              <Check size={13} color={colors.text.inverted} />
            ) : (
              <Settings2 size={13} color={colors.primary.DEFAULT} />
            )}
            <Text style={[styles.manageText, manageMode && styles.manageTextOn]}>
              {manageMode ? 'Terminer' : 'Gérer'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.grid}>
        {categories.map((cat) => {
          const selected = cat.id === selectedCategoryId;
          const { short, hint } = categoryDisplay(cat);
          const isConfirming = confirmDeleteId === cat.id;
          return (
            <Pressable
              key={cat.id}
              onPress={() => (manageMode ? openEdit(cat) : select(cat.id))}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={cat.name}
              style={[styles.tile, selected && !manageMode && styles.tileSelected]}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: selected && !manageMode ? colors.primary.DEFAULT : tint(cat.color) },
                ]}
              >
                <CategoryIcon
                  name={cat.icon}
                  size={15}
                  color={selected && !manageMode ? colors.text.inverted : cat.color || colors.text.secondary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {short}
                </Text>
                <Text style={styles.hint} numberOfLines={1}>
                  {hint}
                </Text>
              </View>

              {manageMode ? (
                <View style={styles.tileActions}>
                  {onEditCategory ? (
                    <Pressable
                      onPress={() => openEdit(cat)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Modifier ${cat.name}`}
                      style={styles.miniBtn}
                    >
                      <Pencil size={13} color={colors.primary.DEFAULT} />
                    </Pressable>
                  ) : null}
                  {onDeleteCategory ? (
                    <Pressable
                      onPress={() => handleDelete(cat)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={isConfirming ? `Confirmer suppression ${cat.name}` : `Supprimer ${cat.name}`}
                      style={[styles.miniBtn, isConfirming && styles.miniBtnDanger]}
                    >
                      <Trash2 size={13} color={isConfirming ? colors.text.inverted : colors.accent.danger} />
                    </Pressable>
                  ) : null}
                </View>
              ) : selected ? (
                <CircleCheck size={15} color={colors.primary.DEFAULT} />
              ) : null}
            </Pressable>
          );
        })}

        <Pressable
          onPress={openCreate}
          accessibilityRole="button"
          accessibilityLabel="Nouvelle catégorie"
          style={({ pressed }) => [styles.tile, styles.newTile, pressed && { opacity: 0.7 }]}
        >
          <CirclePlus size={16} color={colors.text.secondary} />
          <Text style={styles.newText}>Nouvelle</Text>
        </Pressable>
      </View>

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>
              {editingCat ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
            </Text>
            <Input
              label="Nom de la catégorie"
              value={catName}
              onChangeText={(t) => {
                setCatName(t);
                setModalError(null);
              }}
              placeholder="ex : Déplacements, Coiffure, Prime…"
              error={modalError ?? undefined}
            />

            <Text style={styles.iconLabel}>Icône ({CATEGORY_ICON_CHOICES.length} choix)</Text>
            <ScrollView style={styles.iconsScroll} contentContainerStyle={styles.icons} showsVerticalScrollIndicator={false}>
              {CATEGORY_ICON_CHOICES.map((ic) => (
                <Pressable
                  key={ic}
                  onPress={() => setSelectedIcon(ic)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selectedIcon === ic }}
                  style={[
                    styles.iconChoice,
                    selectedIcon === ic && {
                      borderWidth: 2,
                      borderColor: selectedColor,
                      backgroundColor: tint(selectedColor),
                    },
                  ]}
                >
                  <CategoryIcon
                    name={ic}
                    size={16}
                    color={selectedIcon === ic ? selectedColor : colors.text.secondary}
                  />
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.iconLabel}>Couleur</Text>
            <View style={styles.colorRow}>
              {CATEGORY_COLOR_CHOICES.map((hex) => {
                const on = selectedColor === hex;
                return (
                  <Pressable
                    key={hex}
                    onPress={() => setSelectedColor(hex)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={[styles.colorDot, { backgroundColor: hex }, on && styles.colorDotOn]}
                  >
                    {on ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.actions}>
              <Button title="Annuler" onPress={closeModal} variant="outline" style={{ flex: 1 }} />
              <Button
                title={editingCat ? 'Enregistrer' : 'Créer'}
                onPress={submitModal}
                variant="primary"
                loading={loading}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  label: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    letterSpacing: 0.8,
    color: colors.text.secondary,
    textTransform: 'uppercase',
  },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.full,
    backgroundColor: colors.primary.subtle,
  },
  manageBtnOn: { backgroundColor: colors.primary.DEFAULT },
  manageText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.bold,
    color: colors.primary.DEFAULT,
  },
  manageTextOn: { color: colors.text.inverted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: {
    flexBasis: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 46,
    backgroundColor: colors.surface.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surface.border,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  tileSelected: { borderWidth: 2, borderColor: colors.primary.DEFAULT, backgroundColor: colors.primary.subtle },
  iconBox: { width: 28, height: 28, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.primary },
  hint: { fontSize: 10, color: colors.text.secondary },
  tileActions: { flexDirection: 'row', gap: 4 },
  miniBtn: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: colors.surface.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBtnDanger: { backgroundColor: colors.accent.danger },
  newTile: { justifyContent: 'center', borderStyle: 'dashed', borderWidth: 1.5 },
  newText: { fontSize: typography.sizes.bodySm, fontWeight: typography.weights.semibold, color: colors.text.secondary },
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'center', padding: spacing.lg },
  modal: { backgroundColor: colors.surface.card, borderRadius: radii.xl, padding: spacing.base, maxHeight: '88%' },
  modalTitle: { fontSize: typography.sizes.subtitle, fontWeight: typography.weights.bold, color: colors.text.primary, marginBottom: spacing.sm },
  iconLabel: { fontSize: typography.sizes.caption, fontWeight: typography.weights.semibold, color: colors.text.secondary, marginBottom: 6, marginTop: 4 },
  iconsScroll: { maxHeight: 140, marginBottom: spacing.sm },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  iconChoice: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.surface.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.base },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDotOn: { borderWidth: 2, borderColor: colors.text.primary },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
