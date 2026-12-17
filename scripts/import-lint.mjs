#!/usr/bin/env node
// Import linter / domain-isolation gate scaffold (QA §2.2, spec §18).
//
// Rules active now (zero tolerance):
//   1. tgcloud/lib/giveaways/** must never import tgcloud/lib/domains/games/**.
//   2. tgcloud/lib/domains/games/** may import only:
//        - files inside lib/domains/games/** itself,
//        - the shared-lib allowlist: i18n, render, fsm, telegram, security,
//          time, text, config.
//      (bare platform imports such as `sdk` are not domain imports.)
//
// Task 9.1 extends this script with the remaining structural lint families.
// On the empty tree it passes trivially because no module files exist yet.

import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './lib/harness.mjs';

export const TGC_DIR = path.join(REPO_ROOT, 'tgcloud');
export const LIB_DIR = path.join(TGC_DIR, 'lib');
export const GIVEAWAYS_DIR = path.join(LIB_DIR, 'giveaways');
export const GAMES_DIR = path.join(LIB_DIR, 'domains', 'games');

export const GAMES_ALLOWED_LIB_PREFIXES = [
  'i18n/',
  'render/',
  'fsm/',
  'telegram/',
  'security/',
  'time/',
  'text/',
];
export const GAMES_ALLOWED_LIB_FILES = new Set(['config.js']);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function walkJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkJsFiles(full));
    else if (entry.isFile() && /\.(?:m?js)$/.test(entry.name)) files.push(full);
  }
  return files.sort();
}

/** Extract module specifiers from import/export/require forms (line-oriented, static). */
export function extractImportSpecifiers(source) {
  const specifiers = new Set();
  const patterns = [
    // import ... from 'x'  |  export ... from 'x'  (possibly multiline bindings)
    /\b(?:import|export)\s+(?:type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
    // side-effect import 'x'
    /(?:^|[\n;])\s*import\s*['"]([^'"]+)['"]/g,
    // dynamic import('x')
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    // require('x')
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source)) !== null) specifiers.add(match[1]);
  }
  return [...specifiers];
}

function isRelativeSpecifier(specifier) {
  return specifier.startsWith('./') || specifier.startsWith('../');
}

function isAllowedGamesLibImport(absPath) {
  const relFromLib = toPosix(path.relative(LIB_DIR, absPath));
  if (GAMES_ALLOWED_LIB_FILES.has(relFromLib)) return true;
  return GAMES_ALLOWED_LIB_PREFIXES.some(
    (prefix) => relFromLib === prefix.slice(0, -1) || relFromLib.startsWith(prefix),
  );
}

function checkDomainIsolation(files) {
  const violations = [];
  let checked = 0;

  for (const file of files) {
    const inGiveaways = isInside(GIVEAWAYS_DIR, file);
    const inGames = isInside(GAMES_DIR, file);
    if (!inGiveaways && !inGames) continue;
    checked++;
    const relFile = toPosix(path.relative(REPO_ROOT, file));
    const source = fs.readFileSync(file, 'utf8');
    for (const specifier of extractImportSpecifiers(source)) {
      if (!isRelativeSpecifier(specifier)) continue; // bare sdk/platform imports are not domain imports
      const abs = path.resolve(path.dirname(file), specifier);
      if (inGiveaways && isInside(GAMES_DIR, abs)) {
        violations.push(
          `${relFile}: lib/giveaways/** must not import lib/domains/games/** (${specifier})`,
        );
      }
      if (inGames && !isInside(GAMES_DIR, abs)) {
        if (!isInside(LIB_DIR, abs) || !isAllowedGamesLibImport(abs)) {
          const relTarget = toPosix(path.relative(TGC_DIR, abs));
          violations.push(
            `${relFile}: lib/domains/games/** may import only the shared-lib allowlist ` +
              `(i18n, render, fsm, telegram, security, time, text, config); got ${relTarget} (${specifier})`,
          );
        }
      }
    }
  }

  return { checked, violations };
}

function main() {
  const giveawaysFiles = walkJsFiles(GIVEAWAYS_DIR);
  const gamesFiles = walkJsFiles(GAMES_DIR);
  const { violations } = checkDomainIsolation([...giveawaysFiles, ...gamesFiles]);

  if (violations.length) {
    console.error(`[import-lint] FAILED (${violations.length} violation(s)):`);
    for (const violation of violations) console.error(`  - ${violation}`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `[import-lint] OK: ${giveawaysFiles.length} giveaways file(s), ${gamesFiles.length} games file(s) checked`,
  );
}

main();
