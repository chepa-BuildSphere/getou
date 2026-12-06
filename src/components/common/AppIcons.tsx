/**
 * Icônes métier — GERETOU
 * Correspondance clé → icône Lucide pour les catégories et les provenances de revenu.
 * Les clés de catégorie sont celles stockées en base (colonne categories.icon).
 */

import React from 'react';
import {
  ShoppingCart,
  Car,
  Zap,
  House,
  Pill,
  Coffee,
  TriangleAlert,
  Briefcase,
  TrendingUp,
  Gift,
  Handshake,
  Tag,
  Laptop,
  ShoppingBag,
  Coins,
  SprayCan,
  Wrench,
  Fuel,
  Utensils,
  Smartphone,
  GraduationCap,
  PiggyBank,
  Hammer,
  Plane,
  Heart,
  Shield,
  Shirt,
  Bus,
  Wifi,
  BookOpen,
  Scissors,
  Camera,
  Music,
  LucideIcon,
} from 'lucide-react-native';
import { IncomeProvenance } from '../../types/database';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'shopping-cart': ShoppingCart,
  navigation: Car,
  zap: Zap,
  home: House,
  activity: Pill,
  coffee: Coffee,
  'alert-triangle': TriangleAlert,
  briefcase: Briefcase,
  'trending-up': TrendingUp,
  gift: Gift,
  handshake: Handshake,
  tag: Tag,
  droplet: SprayCan,
  wrench: Wrench,
  fuel: Fuel,
  utensils: Utensils,
  smartphone: Smartphone,
  'graduation-cap': GraduationCap,
  'piggy-bank': PiggyBank,
  hammer: Hammer,
  plane: Plane,
  heart: Heart,
  shield: Shield,
  shirt: Shirt,
  bus: Bus,
  wifi: Wifi,
  'book-open': BookOpen,
  scissors: Scissors,
  camera: Camera,
  music: Music,
  coins: Coins,
  'shopping-bag': ShoppingBag,
};

/** Icônes proposées lors de la création ou modification d'une catégorie. */
export const CATEGORY_ICON_CHOICES = [
  'tag',
  'shopping-cart',
  'navigation',
  'bus',
  'fuel',
  'wrench',
  'briefcase',
  'utensils',
  'coffee',
  'zap',
  'wifi',
  'smartphone',
  'home',
  'activity',
  'heart',
  'graduation-cap',
  'book-open',
  'shirt',
  'scissors',
  'hammer',
  'plane',
  'shield',
  'gift',
  'coins',
  'piggy-bank',
  'trending-up',
  'shopping-bag',
  'droplet',
] as const;

export const CATEGORY_COLOR_CHOICES = [
  '#0B4F3A',
  '#0284C7',
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#64748B',
] as const;

export const PROVENANCE_ICONS: Record<IncomeProvenance, LucideIcon> = {
  SALARY: Briefcase,
  FREELANCE: Laptop,
  MISSION: Wrench,
  SALE: ShoppingBag,
  GIFT: Gift,
  LOAN: Handshake,
  OTHER: Coins,
};

interface CategoryIconProps {
  name?: string | null;
  size?: number;
  color: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ name, size = 18, color }) => {
  const Icon = (name && CATEGORY_ICONS[name]) || Tag;
  return <Icon size={size} color={color} />;
};
