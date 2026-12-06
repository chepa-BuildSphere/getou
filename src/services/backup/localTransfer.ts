/**
 * Export & Import Local de Sauvegarde (.json) — GERETOU
 * Permet de transférer 100% des données vers un nouveau téléphone sans serveur :
 * - Sur mobile : génération de fichier .json via expo-file-system (File/Paths) + partage natif
 * - Sur web : téléchargement direct .json et sélection de fichier via <input type="file">
 * - Import : via expo-document-picker (mobile) ou sélecteur de fichier (web)
 */

import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { getDatabase } from '../db/database';
import { BackupFile, exportDatabase, parseBackup } from './backupFormat';
import { getAlertPrefs, setAlertPrefs } from '../storage/prefs';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { AlertPrefs } from '../alerts/alertCore';

function adapt(db: SQLiteDatabase) {
  return {
    all: <T,>(sql: string, params: unknown[] = []) => db.getAllAsync<T>(sql, params as never[]),
    run: async (sql: string, params: unknown[] = []) => {
      await db.runAsync(sql, params as never[]);
    },
  };
}

/** Construit l'objet complet de sauvegarde (base SQLite + préférences d'alertes). */
export async function buildFullBackup(): Promise<{ backup: BackupFile; json: string; filename: string }> {
  const db = await getDatabase();
  const backup = await exportDatabase(adapt(db));
  const prefs = await getAlertPrefs();
  backup.alert_prefs = prefs as unknown as Record<string, unknown>;
  const json = JSON.stringify(backup, null, 2);
  const stamp = backup.created_at.slice(0, 10);
  const filename = `geretou-sauvegarde-${stamp}.json`;
  return { backup, json, filename };
}

/** Exporte et partage / télécharge le fichier de sauvegarde .json. */
export async function exportBackupToFile(): Promise<{ filename: string; bytes: number; shared: boolean }> {
  const { json, filename } = await buildFullBackup();

  if (Platform.OS === 'web') {
    const doc = (globalThis as { document?: Document }).document;
    if (!doc) throw new Error('Export fichier non disponible dans cet environnement.');
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { filename, bytes: json.length, shared: true };
  }

  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(json);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Transférer ma sauvegarde GERETOU',
      UTI: 'public.json',
    });
    return { filename, bytes: json.length, shared: true };
  }

  return { filename, bytes: json.length, shared: false };
}

/** Ouvre le sélecteur de fichier pour choisir une sauvegarde GERETOU (.json). Renvoie null si annulé. */
export async function pickAndParseBackupFile(): Promise<{ backup: BackupFile; fileName: string } | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve, reject) => {
      const doc = (globalThis as { document?: Document }).document;
      if (!doc) {
        reject(new Error('Sélecteur de fichier indisponible.'));
        return;
      }
      const input = doc.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      let settled = false;
      input.onchange = async () => {
        settled = true;
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        try {
          const text = await file.text();
          resolve({ backup: parseBackup(text), fileName: file.name });
        } catch (err) {
          reject(err);
        }
      };
      const onFocus = () => {
        setTimeout(() => {
          if (!settled) resolve(null);
          (globalThis as { removeEventListener?: (t: string, f: () => void) => void }).removeEventListener?.('focus', onFocus);
        }, 400);
      };
      (globalThis as { addEventListener?: (t: string, f: () => void) => void }).addEventListener?.('focus', onFocus);
      input.click();
    });
  }

  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (res.canceled || !res.assets || res.assets.length === 0) {
    return null;
  }

  const asset = res.assets[0];
  const file = new File(asset.uri);
  const raw = await file.text();
  const backup = parseBackup(raw);
  return { backup, fileName: asset.name ?? 'sauvegarde.json' };
}

/** Restaure les préférences d'alertes optionnellement contenues dans la sauvegarde. */
export async function restoreAlertPrefsFromBackup(backup: BackupFile): Promise<void> {
  if (backup.alert_prefs && typeof backup.alert_prefs === 'object') {
    const current = await getAlertPrefs();
    await setAlertPrefs({ ...current, ...(backup.alert_prefs as Partial<AlertPrefs>) });
  }
}
