/**
 * Store de mise à jour de l'application — GERETOU
 * Gère la vérification de version, le cache local et le déclenchement des alertes/notifications.
 */

import { create } from 'zustand';
import { summarizeReleaseNotes, UpdateInfo } from '../services/updates/updateCore';
import {
  CURRENT_APP_VERSION,
  applyAppUpdate,
  checkRemoteUpdate,
  getCachedUpdateState,
} from '../services/updates/updateService';
import { useAlertStore } from './useAlertStore';

export type UpdateStatus = 'idle' | 'checking' | 'available' | 'up_to_date' | 'error';

interface UpdateState {
  currentVersion: string;
  status: UpdateStatus;
  updateInfo: UpdateInfo | null;
  lastCheckedAt: string | null;
  error: string | null;
  isApplying: boolean;
  hydrated: boolean;
  /** Charge le dernier état connu depuis le stockage local. */
  hydrate: () => Promise<void>;
  /** Vérifie les mises à jour disponibles ; notifie l'utilisateur si une nouvelle version est trouvée. */
  checkForUpdates: (options?: { userId?: string; silent?: boolean }) => Promise<UpdateInfo | null>;
  /** Lance le téléchargement ou l'application de la mise à jour disponible. */
  installUpdate: () => Promise<{ ok: boolean; message: string }>;
}

export const useUpdateStore = create<UpdateState>((set, get) => ({
  currentVersion: CURRENT_APP_VERSION,
  status: 'idle',
  updateInfo: null,
  lastCheckedAt: null,
  error: null,
  isApplying: false,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const cached = await getCachedUpdateState();
    const cachedAvailable = cached.info?.available && cached.info.currentVersion === CURRENT_APP_VERSION;
    set({
      hydrated: true,
      lastCheckedAt: cached.lastCheckedAt,
      updateInfo: cached.info,
      status: cachedAvailable ? 'available' : cached.info ? 'up_to_date' : 'idle',
    });
  },

  checkForUpdates: async (options = {}) => {
    if (get().status === 'checking') return get().updateInfo;
    set({ status: 'checking', error: null });
    try {
      const { info, checkedAt } = await checkRemoteUpdate();
      set({
        status: info.available ? 'available' : 'up_to_date',
        updateInfo: info,
        lastCheckedAt: checkedAt,
        error: null,
        hydrated: true,
      });

      if (info.available && options.userId) {
        await useAlertStore.getState().afterAppUpdateAvailable(
          options.userId,
          info.latestVersion,
          summarizeReleaseNotes(info.releaseNotes),
          info.downloadUrl,
          info.releaseUrl
        );
      }

      return info;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vérification impossible pour le moment.';
      set((s) => ({
        status: options.silent && s.updateInfo?.available ? 'available' : 'error',
        error: options.silent ? s.error : msg,
      }));
      return null;
    }
  },

  installUpdate: async () => {
    const info = get().updateInfo;
    if (!info || !info.available) {
      return { ok: false, message: 'Aucune mise à jour disponible à installer.' };
    }
    set({ isApplying: true });
    try {
      return await applyAppUpdate(info);
    } finally {
      set({ isApplying: false });
    }
  },
}));
