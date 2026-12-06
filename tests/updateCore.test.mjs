/**
 * Tests de vérification et comparaison des mises à jour — GERETOU
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compareVersions,
  isUpdateAvailable,
  normalizeVersion,
  parseGitHubRelease,
  parseManifestVersion,
  parseSemver,
  summarizeReleaseNotes,
} from '../src/services/updates/updateCore.ts';

test('normalizeVersion et parseSemver : gèrent v-préfixe et pré-releases', () => {
  assert.equal(normalizeVersion(' v1.2.3 '), '1.2.3');
  assert.deepEqual(parseSemver('v2.4.1'), { major: 2, minor: 4, patch: 1, prerelease: null });
  assert.deepEqual(parseSemver('1.0.0-beta.2'), { major: 1, minor: 0, patch: 0, prerelease: 'beta.2' });
  assert.equal(parseSemver('invalid'), null);
});

test('compareVersions et isUpdateAvailable : détection exacte des nouvelles versions', () => {
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.1', '1.0.0'), 1);
  assert.equal(compareVersions('1.1.0', '1.0.9'), 1);
  assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0-rc.1'), 1);
  assert.equal(compareVersions('0.9.9', '1.0.0'), -1);

  assert.equal(isUpdateAvailable('1.0.0', 'v1.0.1'), true);
  assert.equal(isUpdateAvailable('1.0.0', '1.0.0'), false);
  assert.equal(isUpdateAvailable('1.2.0', '1.1.9'), false);
});

test('parseGitHubRelease : extrait la version, les notes et le lien APK', () => {
  const payload = {
    draft: false,
    tag_name: 'v1.2.0',
    html_url: 'https://github.com/krsidoine7-svg/getou/releases/tag/v1.2.0',
    published_at: '2026-12-01T10:00:00Z',
    body: '## Nouveautés\n- Bouton de mise à jour\n- Notifications push améliorées',
    assets: [
      { name: 'checksums.txt', browser_download_url: 'https://example.com/checksums.txt' },
      { name: 'geretou-1.2.0.apk', browser_download_url: 'https://github.com/krsidoine7-svg/getou/releases/download/v1.2.0/geretou-1.2.0.apk' },
    ],
  };

  const info = parseGitHubRelease(payload, '1.0.0');
  assert.ok(info);
  assert.equal(info.available, true);
  assert.equal(info.currentVersion, '1.0.0');
  assert.equal(info.latestVersion, '1.2.0');
  assert.equal(info.downloadUrl, 'https://github.com/krsidoine7-svg/getou/releases/download/v1.2.0/geretou-1.2.0.apk');
  assert.equal(info.source, 'github-release');

  // Brouillon ignoré
  assert.equal(parseGitHubRelease({ ...payload, draft: true }, '1.0.0'), null);
});

test('parseManifestVersion : repli sur app.json distant', () => {
  const info = parseManifestVersion({ expo: { version: '1.1.0' } }, '1.0.0');
  assert.ok(info);
  assert.equal(info.available, true);
  assert.equal(info.latestVersion, '1.1.0');
  assert.equal(info.source, 'github-manifest');

  const same = parseManifestVersion({ expo: { version: '1.0.0' } }, '1.0.0');
  assert.ok(same);
  assert.equal(same.available, false);
});

test('summarizeReleaseNotes : nettoie le markdown et tronque proprement', () => {
  assert.equal(
    summarizeReleaseNotes('## Nouveautés\n- **Rapide**\n- *Stable*'),
    'Nouveautés · - Rapide · - Stable'
  );
  assert.equal(
    summarizeReleaseNotes(''),
    'Améliorations et correctifs de stabilité pour GERETOU.'
  );
});
