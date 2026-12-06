/**
 * Logique pure de vérification et comparaison des mises à jour — GERETOU
 * Module pur (testable sous Node sans dépendance React Native).
 */

export const GITHUB_REPO_OWNER = 'chepa-BuildSphere';
export const GITHUB_REPO_NAME = 'getou';
export const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_MANIFEST_RAW = `https://raw.githubusercontent.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/main/app.json`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;

export type UpdateSource = 'github-release' | 'github-manifest';

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  available: boolean;
  releaseNotes: string;
  /** URL directe du fichier APK si publié dans la release GitHub. */
  downloadUrl: string | null;
  /** Page web de la release ou du dépôt. */
  releaseUrl: string;
  publishedAt: string | null;
  source: UpdateSource;
}

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

/** Nettoie un numéro de version (ex: "v1.2.3" -> "1.2.3"). */
export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^[vV]/, '');
}

/** Analyse une chaîne semver ("1.2.3" ou "1.2.3-beta.1"). Retourne null si invalide. */
export function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = normalizeVersion(raw);
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2] ?? 0),
    patch: Number(match[3] ?? 0),
    prerelease: match[4] ?? null,
  };
}

/**
 * Compare deux versions semver.
 * Retourne 1 si `a > b`, -1 si `a < b`, 0 si égales ou illisibles.
 */
export function compareVersions(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  // Une version stable (sans pré-release) est supérieure à une pré-release du même triplet
  if (pa.prerelease === null && pb.prerelease !== null) return 1;
  if (pa.prerelease !== null && pb.prerelease === null) return -1;
  if (pa.prerelease && pb.prerelease && pa.prerelease !== pb.prerelease) {
    return pa.prerelease.localeCompare(pb.prerelease, 'en', { numeric: true }) > 0 ? 1 : -1;
  }
  return 0;
}

/** Indique si la version distante est strictement plus récente que la version locale. */
export function isUpdateAvailable(currentVersion: string, remoteVersion: string): boolean {
  return compareVersions(remoteVersion, currentVersion) > 0;
}

interface GitHubAssetLike {
  name?: unknown;
  browser_download_url?: unknown;
}

interface GitHubReleaseLike {
  draft?: unknown;
  prerelease?: unknown;
  tag_name?: unknown;
  name?: unknown;
  body?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  assets?: unknown;
}

/** Analyse la réponse JSON de l'API GitHub Releases (`releases/latest`). */
export function parseGitHubRelease(payload: unknown, currentVersion: string): UpdateInfo | null {
  if (!payload || typeof payload !== 'object') return null;
  const rel = payload as GitHubReleaseLike;
  if (rel.draft === true) return null;

  const rawTag =
    typeof rel.tag_name === 'string' && rel.tag_name.trim()
      ? rel.tag_name
      : typeof rel.name === 'string'
      ? rel.name
      : '';
  const parsed = parseSemver(rawTag);
  if (!parsed) return null;

  const latestVersion = normalizeVersion(rawTag);
  const assets = Array.isArray(rel.assets) ? (rel.assets as GitHubAssetLike[]) : [];
  const apkAsset = assets.find(
    (a) =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a.browser_download_url === 'string' &&
      a.browser_download_url.startsWith('https://')
  );

  const releaseUrl =
    typeof rel.html_url === 'string' && rel.html_url.startsWith('https://')
      ? rel.html_url
      : GITHUB_RELEASES_PAGE;

  return {
    currentVersion: normalizeVersion(currentVersion),
    latestVersion,
    available: isUpdateAvailable(currentVersion, latestVersion),
    releaseNotes: typeof rel.body === 'string' ? rel.body.trim() : '',
    downloadUrl: typeof apkAsset?.browser_download_url === 'string' ? apkAsset.browser_download_url : null,
    releaseUrl,
    publishedAt: typeof rel.published_at === 'string' ? rel.published_at : null,
    source: 'github-release',
  };
}

/** Analyse un manifeste `app.json` ou `package.json` distant en repli si aucune release GitHub n'existe. */
export function parseManifestVersion(
  payload: unknown,
  currentVersion: string,
  fallbackReleaseUrl: string = GITHUB_RELEASES_PAGE
): UpdateInfo | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  const expo = obj.expo && typeof obj.expo === 'object' ? (obj.expo as Record<string, unknown>) : null;
  const rawVersion =
    typeof expo?.version === 'string'
      ? expo.version
      : typeof obj.version === 'string'
      ? obj.version
      : '';
  if (!parseSemver(rawVersion)) return null;

  const latestVersion = normalizeVersion(rawVersion);
  const downloadUrl =
    typeof obj.downloadUrl === 'string' && obj.downloadUrl.startsWith('https://')
      ? obj.downloadUrl
      : null;
  const releaseNotes = typeof obj.releaseNotes === 'string' ? obj.releaseNotes.trim() : '';

  return {
    currentVersion: normalizeVersion(currentVersion),
    latestVersion,
    available: isUpdateAvailable(currentVersion, latestVersion),
    releaseNotes,
    downloadUrl,
    releaseUrl: fallbackReleaseUrl,
    publishedAt: null,
    source: 'github-manifest',
  };
}

/** Résumé lisible des notes de version (tronqué proprement pour l'UI et les notifications). */
export function summarizeReleaseNotes(notes: string, maxLength = 180): string {
  const clean = notes
    .replace(/^#+\s*/gm, '')
    .replace(/[*_`]/g, '')
    .replace(/\r?\n+/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Améliorations et correctifs de stabilité pour GERETOU.';
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}
