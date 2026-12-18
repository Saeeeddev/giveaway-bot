#!/usr/bin/env node
// i18n parity gate (QA §2.2, §10; task 1.4 activation).
//
// Fails when:
//   1. en/fa/ru catalogs are missing or one is not a flat key → string map;
//   2. a key exists in one language catalog but not all three;
//   3. interpolation placeholders ({n}, {name}, ...) differ per key
//      (including placeholder occurrence counts);
//   4. miniapp/src/messages.json is missing or out of sync with the catalogs
//      (run `npm run messages-export`);
//   5. any rendered test-screen fixture contains raw `${` / `{placeholder}`
//      leftovers (scan hook over tests/fixtures/rendered and
//      tests/fixtures/screens; fixtures arrive with the screen catalog).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REPO_ROOT } from './lib/harness.mjs';
import { MESSAGES_FILE, validateMessagesExport } from './export-messages.mjs';

export const LANGS = Object.freeze(['en', 'fa', 'ru']);
export const CATALOG_DIR = path.join(REPO_ROOT, 'tgcloud', 'lib', 'i18n');
export const RENDERED_FIXTURE_DIRS = [
  path.join(REPO_ROOT, 'tests', 'fixtures', 'rendered'),
  path.join(REPO_ROOT, 'tests', 'fixtures', 'screens'),
];

function catalogPath(lang) {
  return path.join(CATALOG_DIR, `${lang}.js`);
}

export function isStringMap(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === 'string')
  );
}

export function resolveCatalogExport(mod, lang) {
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

/** Placeholder tokens in a template, sorted and retaining duplicates. */
export function placeholdersOf(text) {
  return (String(text).match(/\{[A-Za-z0-9_]+\}/g) ?? []).sort();
}

/**
 * Pure parity check over `{ en, fa, ru }` catalog maps. Returns human-readable
 * failure groups (one string per issue group); empty array = parity holds.
 */
export function validateCatalogs(catalogs, langs = LANGS) {
  const failures = [];
  if (catalogs === null || typeof catalogs !== 'object') {
    return ['catalogs must be an object keyed by language'];
  }
  const missingMaps = [];
  for (const lang of langs) {
    if (!isStringMap(catalogs[lang])) missingMaps.push(lang);
  }
  if (missingMaps.length) {
    failures.push(`invalid or missing catalog map(s): ${missingMaps.join(', ')}`);
    return failures;
  }

  const emptyLangs = langs.filter((lang) => Object.keys(catalogs[lang]).length === 0);
  if (emptyLangs.length) {
    failures.push(`catalog(s) have no keys: ${emptyLangs.join(', ')}`);
  }

  const allKeys = new Set();
  for (const lang of langs) {
    for (const key of Object.keys(catalogs[lang])) allKeys.add(key);
  }
  const sortedKeys = [...allKeys].sort();

  const missingKeys = [];
  const placeholderMismatches = [];
  for (const key of sortedKeys) {
    for (const lang of langs) {
      if (!Object.prototype.hasOwnProperty.call(catalogs[lang], key)) {
        missingKeys.push(`${key} (missing in ${lang})`);
      }
    }
    const present = langs.filter((lang) =>
      Object.prototype.hasOwnProperty.call(catalogs[lang], key),
    );
    if (present.length === langs.length) {
      const reference = placeholdersOf(catalogs[langs[0]][key]).join(',');
      for (const lang of langs.slice(1)) {
        const actual = placeholdersOf(catalogs[lang][key]).join(',');
        if (actual !== reference) {
          placeholderMismatches.push(
            `${key}: ${langs[0]}=${reference || '(none)'} vs ${lang}=${actual || '(none)'}`,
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
  return failures;
}

export function collectFixtureFiles(dirs = RENDERED_FIXTURE_DIRS) {
  const files = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.json')) files.push(full);
    }
  };
  for (const dir of dirs) walk(dir);
  return files.sort();
}

export function findRawLeftovers(value, trail, found = []) {
  if (typeof value === 'string') {
    if (value.includes('${') || /\{[A-Za-z_][A-Za-z0-9_]*\}/.test(value)) {
      found.push(`${trail}: ${JSON.stringify(value)}`);
    }
    return found;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => findRawLeftovers(item, `${trail}[${index}]`, found));
    return found;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      findRawLeftovers(item, trail ? `${trail}.${key}` : key, found);
    }
  }
  return found;
}

function describeList(items, limit = 20) {
  const shown = items.slice(0, limit).map((item) => `  - ${item}`);
  if (items.length > limit) shown.push(`  ... and ${items.length - limit} more`);
  return shown.join('\n');
}

async function main() {
  const existing = LANGS.filter((lang) => fs.existsSync(catalogPath(lang)));
  if (existing.length === 0) {
    console.error(
      '[i18n-parity] FAILED: no catalogs found under tgcloud/lib/i18n/ (expected en.js, fa.js, ru.js)',
    );
    process.exitCode = 1;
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
      failures.push(...validateCatalogs(catalogs, LANGS));

      const exportIssues = validateMessagesExport(catalogs, MESSAGES_FILE);
      if (exportIssues.length) {
        failures.push(
          `messages export failed (${exportIssues.length} issue(s)):\n` +
            describeList(exportIssues),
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
      failures.push(
        `invalid rendered fixture JSON ${path.relative(REPO_ROOT, file)}: ${err.message}`,
      );
      continue;
    }
    findRawLeftovers(parsed, path.relative(REPO_ROOT, file), renderedLeftovers);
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
    `[i18n-parity] OK: ${keyCounts.join(' ')} (${fixtureFiles.length} rendered fixture file(s) scanned; messages export in sync)`,
  );
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((err) => {
    console.error(`[i18n-parity] Error: ${err?.stack ?? err}`);
    process.exitCode = 1;
  });
}
