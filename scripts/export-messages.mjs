#!/usr/bin/env node
// Export the backend i18n catalogs into the Mini App's single source file
// (spec §13; task 1.4). Writes miniapp/src/messages.json deterministically
// (`{ en, fa, ru }`, sorted keys, 2-space JSON + trailing newline) so the
// Mini App bundle and the bot share exactly the same dictionaries.
//
// Usage:
//   node scripts/export-messages.mjs          write miniapp/src/messages.json
//   node scripts/export-messages.mjs --check  exit 1 if the file is missing/drifted

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REPO_ROOT } from './lib/harness.mjs';

export const LANGS = Object.freeze(['en', 'fa', 'ru']);
export const CATALOG_DIR = path.join(REPO_ROOT, 'tgcloud', 'lib', 'i18n');
export const MESSAGES_FILE = path.join(REPO_ROOT, 'miniapp', 'src', 'messages.json');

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

export async function loadCatalog(lang, dir = CATALOG_DIR) {
  const file = path.join(dir, `${lang}.js`);
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
  const catalog = resolveCatalogExport(mod, lang);
  if (!catalog) {
    throw new Error(
      `${path.relative(REPO_ROOT, file)} must export a flat key → string map`,
    );
  }
  return catalog;
}

export async function loadCatalogs(dir = CATALOG_DIR) {
  const catalogs = {};
  for (const lang of LANGS) {
    catalogs[lang] = await loadCatalog(lang, dir);
  }
  return catalogs;
}

function sortedMap(map) {
  const out = {};
  for (const key of Object.keys(map).sort()) out[key] = map[key];
  return out;
}

export function buildMessages(catalogs) {
  if (catalogs === null || typeof catalogs !== 'object') {
    throw new TypeError('buildMessages expects a { en, fa, ru } catalog map');
  }
  const messages = {};
  for (const lang of LANGS) {
    const catalog = catalogs[lang];
    if (!isStringMap(catalog)) {
      throw new TypeError(`buildMessages: catalog "${lang}" must be a string map`);
    }
    messages[lang] = sortedMap(catalog);
  }
  return messages;
}

export function serializeMessages(messages) {
  return `${JSON.stringify(messages, null, 2)}\n`;
}

export function exportMessages({ file = MESSAGES_FILE, catalogs } = {}) {
  const resolved = catalogs ?? null;
  if (resolved !== null) {
    return writeMessages(file, resolved);
  }
  return loadCatalogs().then((loaded) => writeMessages(file, loaded));
}

function writeMessages(file, catalogs) {
  const serialized = serializeMessages(buildMessages(catalogs));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, serialized, 'utf8');
  return serialized;
}

export function validateMessagesExport(catalogs, file = MESSAGES_FILE) {
  const issues = [];
  if (!fs.existsSync(file)) {
    issues.push(`missing export file ${path.relative(REPO_ROOT, file)}`);
    return issues;
  }
  let expected;
  try {
    expected = serializeMessages(buildMessages(catalogs));
  } catch (err) {
    issues.push(`cannot build expected export: ${err.message}`);
    return issues;
  }
  let actual;
  try {
    actual = fs.readFileSync(file, 'utf8');
  } catch (err) {
    issues.push(`cannot read ${path.relative(REPO_ROOT, file)}: ${err.message}`);
    return issues;
  }
  if (actual !== expected) {
    let parsed = null;
    try {
      parsed = JSON.parse(actual);
    } catch {
      // reported as drift below
    }
    if (!parsed) {
      issues.push(
        `${path.relative(REPO_ROOT, file)} is not valid JSON or out of sync; run npm run messages-export`,
      );
    } else {
      issues.push(
        `${path.relative(REPO_ROOT, file)} is out of sync with tgcloud/lib/i18n/{en,fa,ru}.js; run npm run messages-export`,
      );
    }
  }
  return issues;
}

export async function checkMessagesExport(file = MESSAGES_FILE, dir = CATALOG_DIR) {
  const catalogs = await loadCatalogs(dir);
  return validateMessagesExport(catalogs, file);
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const checkOnly = process.argv.includes('--check');
  if (checkOnly) {
    const issues = await checkMessagesExport();
    if (issues.length) {
      console.error('[export-messages] FAILED:');
      for (const issue of issues) console.error(`  - ${issue}`);
      process.exitCode = 1;
    } else {
      console.log(`[export-messages] OK: ${path.relative(REPO_ROOT, MESSAGES_FILE)} is in sync`);
    }
  } else {
    const catalogs = await loadCatalogs();
    exportMessages({ catalogs });
    const counts = LANGS.map((lang) => `${lang}=${Object.keys(catalogs[lang]).length}`);
    console.log(
      `[export-messages] Wrote ${path.relative(REPO_ROOT, MESSAGES_FILE)} (${counts.join(' ')})`,
    );
  }
}
