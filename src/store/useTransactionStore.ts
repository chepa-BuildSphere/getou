/**
 * Zustand Store des Transactions & Catégories — GERETOU
 */

import { create } from 'zustand';
import { useAlertStore } from './useAlertStore';
import {
  TransactionService,
  CreateExpenseParams,
  CreateIncomeParams,
} from '../services/transaction/transactionService';
import type { UpdateTransactionParams } from '../services/transaction/transactionCore';
import { Transaction, Category } from '../types/database';

interface TransactionState {
  categories: Category[];
  recentTransactions: Transaction[];
  selectedCategoryId: string | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchCategories: (type?: 'EXPENSE' | 'INCOME') => Promise<void>;
  fetchRecentTransactions: (userId: string) => Promise<void>;
  selectCategory: (categoryId: string) => void;
  createExpense: (params: CreateExpenseParams) => Promise<Transaction | null>;
  createIncome: (params: CreateIncomeParams) => Promise<{ transaction: Transaction; isDebtCreated: boolean } | null>;
  editTransaction: (params: UpdateTransactionParams) => Promise<{ transaction: Transaction | null; error: string | null }>;
  addCustomCategory: (
    name: string,
    icon: string,
    color: string,
    type: 'EXPENSE' | 'INCOME' | 'BOTH'
  ) => Promise<Category | null>;
  editCategory: (
    categoryId: string,
    params: { name: string; icon: string; color: string },
    filterType?: 'EXPENSE' | 'INCOME'
  ) => Promise<string | null>;
  removeCategory: (
    categoryId: string,
    filterType?: 'EXPENSE' | 'INCOME'
  ) => Promise<string | null>;
}

export const useTransactionStore = create<TransactionState>((set, get) => ({
  categories: [],
  recentTransactions: [],
  selectedCategoryId: null,
  isLoading: false,
  error: null,

  fetchCategories: async (type) => {
    try {
      const cats = await TransactionService.getCategories(type);
      const current = get().selectedCategoryId;
      const stillValid = current && cats.some((c) => c.id === current);
      set({
        categories: cats,
        selectedCategoryId: stillValid ? current : cats[0]?.id || null,
      });
    } catch (err: any) {
      set({ error: err.message });
    }
  },

  fetchRecentTransactions: async (userId) => {
    try {
      set({ isLoading: true, error: null });
      const txs = await TransactionService.getRecentTransactions(userId);
      set({ recentTransactions: txs, isLoading: false });
    } catch (err: any) {
      set({ isLoading: false, error: err.message });
    }
  },

  selectCategory: (categoryId) => {
    set({ selectedCategoryId: categoryId });
  },

  createExpense: async (params) => {
    try {
      set({ isLoading: true, error: null });
      const tx = await TransactionService.recordExpense(params);
      await get().fetchRecentTransactions(params.userId);
      // Plafonds de budget franchis → alerte (+ notification selon les réglages)
      await useAlertStore.getState().afterExpense(params.userId, params.amount, params.categoryId);
      set({ isLoading: false });
      return tx;
    } catch (err: any) {
      set({ isLoading: false, error: err.message });
      return null;
    }
  },

  createIncome: async (params) => {
    try {
      set({ isLoading: true, error: null });
      const result = await TransactionService.recordIncome(params);
      await get().fetchRecentTransactions(params.userId);
      // Coach Nouchi : rappel d'épargne et notification djaï rentré
      await useAlertStore.getState().afterIncome(params.userId, params.amount);
      set({ isLoading: false });
      return result;
    } catch (err: any) {
      set({ isLoading: false, error: err.message });
      return null;
    }
  },

  editTransaction: async (params) => {
    try {
      set({ isLoading: true, error: null });
      const updated = await TransactionService.updateTransaction(params);
      await get().fetchRecentTransactions(params.userId);
      set({ isLoading: false });
      return { transaction: updated, error: null };
    } catch (err: any) {
      const msg = err?.message || 'Modification impossible.';
      set({ isLoading: false, error: msg });
      return { transaction: null, error: msg };
    }
  },

  addCustomCategory: async (name, icon, color, type) => {
    try {
      set({ isLoading: true, error: null });
      const newCat = await TransactionService.createCustomCategory(name, icon, color, type);
      await get().fetchCategories(type === 'BOTH' ? undefined : type);
      set({ selectedCategoryId: newCat.id, isLoading: false });
      return newCat;
    } catch (err: any) {
      set({ isLoading: false, error: err.message });
      return null;
    }
  },

  editCategory: async (categoryId, params, filterType) => {
    try {
      set({ isLoading: true, error: null });
      await TransactionService.updateCategory(categoryId, params);
      await get().fetchCategories(filterType);
      set({ isLoading: false });
      return null;
    } catch (err: any) {
      const msg = err?.message || 'Modification impossible.';
      set({ isLoading: false, error: msg });
      return msg;
    }
  },

  removeCategory: async (categoryId, filterType) => {
    try {
      set({ isLoading: true, error: null });
      await TransactionService.deleteCategory(categoryId);
      await get().fetchCategories(filterType);
      set({ isLoading: false });
      return null;
    } catch (err: any) {
      const msg = err?.message || 'Suppression impossible.';
      set({ isLoading: false, error: msg });
      return msg;
    }
  },
}));
