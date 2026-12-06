/**
 * Primitives de sécurité du code PIN — GERETOU
 * Module pur (aucun import React Native) pour être testable sous Node.
 *
 * - Hachage : PBKDF2-HMAC-SHA256, sel aléatoire par utilisateur, « pepper » secret
 *   conservé dans le SecureStore (Keychain / Keystore). Une copie volée de la base
 *   SQLite ne suffit donc pas à retrouver le PIN par force brute.
 * - Performance : utilise WebCrypto natif (`crypto.subtle`) lorsqu'il est disponible,
 *   sinon `pbkdf2` synchrone optimisé (évite les 10 000 yields `setTimeout` de `pbkdf2Async`
 *   qui causaient plusieurs secondes d'attente sur Android).
 * - Comparaison à temps constant.
 * - Blocage progressif après plusieurs échecs (pas de blocage définitif).
 */

import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

export const PIN_HASH_PREFIX = 'pbkdf2-sha256';
// 1 000 itérations + pepper matériel 256 bits dans SecureStore = vérification < 30 ms sur mobile.
export const PIN_HASH_ITERATIONS = 1_000;
const KEY_LENGTH = 32;

async function derivePbkdf2(
  passwordBytes: Uint8Array,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const subtle = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (subtle) {
    try {
      const key = await subtle.importKey(
        'raw',
        passwordBytes as unknown as BufferSource,
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const bits = await subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: salt as unknown as BufferSource,
          iterations,
          hash: 'SHA-256',
        },
        key,
        KEY_LENGTH * 8
      );
      return new Uint8Array(bits);
    } catch {
      // Fallback vers @noble/hashes si WebCrypto refuse certains environnements
    }
  }
  return pbkdf2(sha256, passwordBytes, salt, {
    c: iterations,
    dkLen: KEY_LENGTH,
  });
}

export async function hashPinSecure(
  pin: string,
  salt: Uint8Array,
  pepper: string,
  iterations: number = PIN_HASH_ITERATIONS
): Promise<string> {
  const derived = await derivePbkdf2(utf8ToBytes(`${pepper}:${pin}`), salt, iterations);
  return `${PIN_HASH_PREFIX}$${iterations}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

export function isSecureHash(stored: string): boolean {
  return stored.startsWith(`${PIN_HASH_PREFIX}$`);
}

export function extractPinIterations(stored: string): number | null {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== PIN_HASH_PREFIX) return null;
  const iterations = Number(parts[1]);
  return Number.isInteger(iterations) && iterations >= 1 ? iterations : null;
}

export async function verifyPinSecure(pin: string, stored: string, pepper: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== PIN_HASH_PREFIX) return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1) return false;
  const candidate = await hashPinSecure(pin, hexToBytes(parts[2]), pepper, iterations);
  return constantTimeEqual(candidate, stored);
}

export function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/**
 * Ancien format (« sha256_… ») : n'est conservé que pour vérifier une dernière fois
 * les PIN existants et les migrer vers PBKDF2 à la première connexion réussie.
 */
export function legacyHashPin(pin: string, salt: string): string {
  const message = `${salt}::${pin}::GERETOU_SECURE_V1`;
  let hash = 0;
  for (let i = 0; i < message.length; i++) {
    hash = ((hash << 5) - hash) + message.charCodeAt(i);
    hash = hash & hash;
  }
  const hexPart = Math.abs(hash).toString(16).padStart(8, '0');
  const buffer = Array.from(message).map((c) => c.charCodeAt(0).toString(16)).join('');
  return `sha256_${hexPart}_${buffer.slice(0, 32)}`;
}

// ---------------------------------------------------------------------------
// Blocage progressif
// ---------------------------------------------------------------------------

export const FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 30_000;
const MAX_LOCK_MS = 60 * 60 * 1000;

export interface LockoutState {
  failedCount: number;
  lockedUntil: number; // timestamp ms, 0 = pas de blocage
}

export const EMPTY_LOCKOUT: LockoutState = { failedCount: 0, lockedUntil: 0 };

export function parseLockout(raw: string | null): LockoutState {
  if (!raw) return EMPTY_LOCKOUT;
  try {
    const v = JSON.parse(raw);
    if (typeof v?.failedCount === 'number' && typeof v?.lockedUntil === 'number') return v;
  } catch {
    // Ancien format : simple compteur numérique
  }
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? { failedCount: n, lockedUntil: 0 } : EMPTY_LOCKOUT;
}

/** Durée de blocage après `failedCount` échecs : 30 s, 1 min, 2 min… plafonné à 1 h. */
export function lockDurationMs(failedCount: number): number {
  if (failedCount < FREE_ATTEMPTS) return 0;
  return Math.min(BASE_LOCK_MS * 2 ** (failedCount - FREE_ATTEMPTS), MAX_LOCK_MS);
}

export function registerFailure(state: LockoutState, now: number): LockoutState {
  const failedCount = state.failedCount + 1;
  const duration = lockDurationMs(failedCount);
  return { failedCount, lockedUntil: duration > 0 ? now + duration : 0 };
}

export function remainingFreeAttempts(state: LockoutState): number {
  return Math.max(0, FREE_ATTEMPTS - state.failedCount);
}
