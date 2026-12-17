#!/usr/bin/env node
// i18n parity gate scaffold (QA §2.2, §10; activates fully in task 1.4).
//
// Fails when:
//   1. en/fa/ru catalogs exist but any of the three is missing;
//   2. a key exists in one language catalog but not all three;
//   3. interpolation placeholders ({n}, {name}, ...) differ per key;
//   4. any rendered test-screen fixture contains raw `${` / `{placeholder}`
//      leftovers (scan hook over tests/fixtures/rendered; fixtures arrive with
//      the screen catalog in later tasks).
//
// On the empty tree (no catalogs yet) it passes trivially with a notice.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './lib/harness.mjs';

export const LANGS = ['en', 'fa', 'ru'];
export const CATALOG_DIR = path.join(REPO_ROOT, 'tgcloud', 'lib', 'i18n');
export const RENDERED_FIXTURE_DIRS = [
  path.join(REPO_ROOT, 'tests', 'fixtures', 'rendered'),
  path.join(REPO_ROOT, 'tests', 'fixtures', 'screens'),
];

function catalogPath(lang) {
  return path.join(CATALOG_DIR, `${lang}.js`);
}

function isStringMap(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === 'string')
  );
}

function resolveCatalogExport(mod, lang) {
  const candidates = [mod.default, mod[lang], mod.catalog, mod.messages];
  for (const candidate of candidates) {
    if (isStringMap(candidate)) return candidate;
  }
  if (isStringMap(mod)) return mod;
  return null;
}

async function loadCatalog(lang) {
  const file = catalogPath(lang);
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
  const catalog = resolveCatalogExport(mod, lang);
  if (!catalog) {
    throw new Error(
      `${path.relative(REPO_ROOT, file)} must export a flat key → string map ` +
        '(default export, named language export, or named catalog/messages)',
    );
  }
  return catalog;
}

function placeholdersOf(text) {
  return [...new Set(String(text).match(/\{[A-Za-z0-9_]+\}/g) ?? [])].sort();
}

function collectFixtureFiles() {
  const files = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.json')) files.push(full);
    }
  };
  for (const dir of RENDERED_FIXTURE_DIRS) walk(dir);
  return files.sort();
}

function findRawLeftovers(value, trail, found) {
  if (typeof value === 'string') {
    if (value.includes('${') || /\{[A-Za-z_][A-Za-z0-9_]*\}/.test(value)) {
      found.push(`${trail}: ${JSON.stringify(value)}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => findRawLeftovers(item, `${trail}[${index}]`, found));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      findRawLeftovers(item, trail ? `${trail}.${key}` : key, found);
    }
  }
}

function describeList(items, limit = 20) {
  const shown = items.slice(0, limit).map((item) => `  - ${item}`);
  if (items.length > limit) shown.push(`  ... and ${items.length - limit} more`);
  return shown.join('\n');
}

async function main() {
  const existing = LANGS.filter((lang) => fs.existsSync(catalogPath(lang)));
  if (existing.length === 0) {
    console.warn(
      '[i18n-parity] No catalogs found under tgcloud/lib/i18n/ — gate inactive until task 1.4 adds en/fa/ru.',
    );
    return;
  }

  const failures = [];
  let loadedCatalogs = null;
  const missingFiles = LANGS.filter((lang) => !fs.existsSync(catalogPath(lang)));
  if (missingFiles.length) {
    failures.push(
      `missing catalog file(s): ${missingFiles
        .map((lang) => path.relative(REPO_ROOT, catalogPath(lang)))
        .join(', ')}`,
    );
  } else {
    const catalogs = {};
    for (const lang of LANGS) {
      try {
        catalogs[lang] = await loadCatalog(lang);
      } catch (err) {
        failures.push(`failed to load ${lang}: ${err.message}`);
      }
    }

    if (!failures.length) {
      loadedCatalogs = catalogs;
      const allKeys = new Set();
      for (const lang of LANGS) {
        for (const key of Object.keys(catalogs[lang])) allKeys.add(key);
      }
      const sortedKeys = [...allKeys].sort();

      const missingKeys = [];
      const placeholderMismatches = [];
      for (const key of sortedKeys) {
        for (const lang of LANGS) {
          if (!Object.prototype.hasOwnProperty.call(catalogs[lang], key)) {
            missingKeys.push(`${key} (missing in ${lang})`);
          }
        }
        const present = LANGS.filter((lang) =>
          Object.prototype.hasOwnProperty.call(catalogs[lang], key),
        );
        if (present.length === LANGS.length) {
          const reference = placeholdersOf(catalogs.en[key]).join(',');
          for (const lang of ['fa', 'ru']) {
            const actual = placeholdersOf(catalogs[lang][key]).join(',');
            if (actual !== reference) {
              placeholderMismatches.push(
                `${key}: en=${reference || '(none)'} vs ${lang}=${actual || '(none)'}`,
              );
            }
          }
        }
      }

      if (missingKeys.length) {
        failures.push(
          `key parity failed (${missingKeys.length} missing key/language entries):\n` +
            describeList(missingKeys),
        );
      }
      if (placeholderMismatches.length) {
        failures.push(
          `placeholder parity failed (${placeholderMismatches.length} keys):\n` +
            describeList(placeholderMismatches),
        );
      }
    }
  }

  const fixtureFiles = collectFixtureFiles();
  const renderedLeftovers = [];
  for (const file of fixtureFiles) {
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      failures.push(`invalid rendered fixture JSON ${path.relative(REPO_ROOT, file)}: ${err.message}`);
      continue;
    }
    const found = [];
    findRawLeftovers(parsed, path.relative(REPO_ROOT, file), found);
    renderedLeftovers.push(...found);
  }
  if (renderedLeftovers.length) {
    failures.push(
      `rendered screen leftovers found (${renderedLeftovers.length}):\n` +
        describeList(renderedLeftovers),
    );
  }

  if (failures.length) {
    console.error(`[i18n-parity] FAILED (${failures.length} issue group(s)):`);
    for (const failure of failures) console.error(failure);
    process.exitCode = 1;
    return;
  }

  const keyCounts = LANGS.map((lang) => `${lang}=${Object.keys(loadedCatalogs[lang]).length}`);
  console.log(
    `[i18n-parity] OK: ${keyCounts.join(' ')} (${fixtureFiles.length} rendered fixture file(s) scanned)`,
  );
}

main().catch((err) => {
  console.error(`[i18n-parity] Error: ${err?.stack ?? err}`);
  process.exit(1);
});
