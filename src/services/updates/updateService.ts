/**
 * Service de vérification et d'application des mises à jour — GERETOU
 * Vérifie les nouvelles versions sur GitHub Releases (avec repli sur app.json)
 * et déclenche l'installation APK (mobile) ou le rechargement PWA (web).
 */

import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import appConfig from '../../../app.json';
import { getJSON, setJSON } from '../storage/prefs';
import {
  GITHUB_MANIFEST_RAW,
  GITHUB_RELEASES_API,
  GITHUB_RELEASES_PAGE,
  UpdateInfo,
  parseGitHubRelease,
  parseManifestVersion,
} from './updateCore';

export const CURRENT_APP_VERSION: string = appConfig.expo.version || '1.0.0';
const UPDATE_CACHE_KEY = 'geretou_update_state';
const REQUEST_TIMEOUT_MS = 8000;

export interface CachedUpdateState {
  lastCheckedAt: string | null;
  info: UpdateInfo | null;
}

export async function getCachedUpdateState(): Promise<CachedUpdateState> {
  const cached = await getJSON<CachedUpdateState>(UPDATE_CACHE_KEY);
  return cached ?? { lastCheckedAt: null, info: null };
}

async function saveCachedUpdateState(state: CachedUpdateState): Promise<void> {
  await setJSON(UPDATE_CACHE_KEY, state);
}

async function fetchJsonWithTimeout(url: string, headers: Record<string, string> = {}): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', ...headers },
      signal: controller.signal,
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/** Vérifie si un Service Worker Web a une mise à jour en attente. */
async function hasWaitingWebServiceWorker(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return false;
    await reg.update().catch(() => {});
    return Boolean(reg.waiting);
  } catch {
    return false;
  }
}

/**
 * Interroge le dépôt distant pour savoir si une mise à jour de GERETOU est disponible.
 * En cas d'erreur réseau (mode hors-ligne), lève une erreur explicite sans bloquer l'app.
 */
export async function checkRemoteUpdate(): Promise<{ info: UpdateInfo; checkedAt: string }> {
  const checkedAt = new Date().toISOString();

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Aucune connexion Internet détectée.');
  }

  let info: UpdateInfo | null = null;

  try {
    const releaseRes = await fetchJsonWithTimeout(GITHUB_RELEASES_API, {
      Accept: 'application/vnd.github+json',
    });

    if (releaseRes.status >= 200 && releaseRes.status < 300) {
      info = parseGitHubRelease(releaseRes.data, CURRENT_APP_VERSION);
    } else if (releaseRes.status !== 404 && releaseRes.status !== 403) {
      throw new Error(`Le serveur de mise à jour a répondu (${releaseRes.status}).`);
    }
  } catch (err) {
    // Repli vers le manifeste brut si la requête release a échoué (ex: timeout/rate-limit),
    // mais si c'est une erreur réseau totale le repli échouera aussi proprement.
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Délai dépassé lors de la vérification des mises à jour.');
    }
  }

  if (!info) {
    const manifestUrl = `${GITHUB_MANIFEST_RAW}?t=${Date.now()}`;
    const manifestRes = await fetchJsonWithTimeout(manifestUrl);
    if (manifestRes.status >= 200 && manifestRes.status < 300) {
      info = parseManifestVersion(manifestRes.data, CURRENT_APP_VERSION, GITHUB_RELEASES_PAGE);
    } else {
      throw new Error('Impossible de joindre le serveur des mises à jour.');
    }
  }

  if (!info) {
    throw new Error('Réponse de version invalide.');
  }

  // Sur Web/PWA, vérifie également si un Service Worker en attente est prêt à être activé
  if (Platform.OS === 'web' && !info.available) {
    const swWaiting = await hasWaitingWebServiceWorker();
    if (swWaiting) {
      info = {
        ...info,
        available: true,
        releaseNotes: 'Une nouvelle version web est prête à être activée.',
      };
    }
  }

  await saveCachedUpdateState({ lastCheckedAt: checkedAt, info });
  return { info, checkedAt };
}

/**
 * Lance la mise à jour :
 * - Sur Web : active le Service Worker en attente ou recharge l'application, ou ouvre la release si demandé.
 * - Sur Mobile : télécharge l'APK (si présent) ou ouvre la page de release dans le navigateur système.
 */
export async function applyAppUpdate(info: UpdateInfo): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
      if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
        window.location.reload();
        return { ok: true, message: 'Rechargement de la nouvelle version…' };
      }
    } catch {
      // Repli vers ouverture de la page de release
    }
  }

  const targetUrl = info.downloadUrl || info.releaseUrl || GITHUB_RELEASES_PAGE;

  try {
    if (info.downloadUrl && Platform.OS === 'android') {
      const canOpen = await Linking.canOpenURL(targetUrl);
      if (canOpen) {
        await Linking.openURL(targetUrl);
        return {
          ok: true,
          message: 'Téléchargement de la mise à jour lancé dans votre navigateur.',
        };
      }
    }
    await WebBrowser.openBrowserAsync(targetUrl);
    return {
      ok: true,
      message: info.downloadUrl
        ? 'Téléchargement de la nouvelle version ouvert.'
        : 'Page de mise à jour ouverte.',
    };
  } catch {
    try {
      await Linking.openURL(targetUrl);
      return { ok: true, message: 'Lien de mise à jour ouvert.' };
    } catch {
      return {
        ok: false,
        message: "Impossible d'ouvrir le lien de mise à jour sur cet appareil.",
      };
    }
  }
}
