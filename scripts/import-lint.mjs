#!/usr/bin/env node
// Import linter / structural gates (QA §2.2, spec §16/§18, S9 full lint).
//
// Families:
//   1. Domain isolation (giveaways ↛ games; games only shared lib).
//   2. L12: no parse_mode in tgcloud/.
//   3. SEC-02: endpoints never read identity from input.user / input.from.
//   4. L1: no setTimeout/setInterval in tgcloud/.
//   5. L7: no npm packages in tgcloud/ except sdk / sdk/*.
//   6. SEC-01: no CLI/bot token literals in tracked files.
//   7. node --check syntax over tgcloud/**/*.js.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './lib/harness.mjs';

export const TGC_DIR = path.join(REPO_ROOT, 'tgcloud');
export const LIB_DIR = path.join(TGC_DIR, 'lib');
export const GIVEAWAYS_DIR = path.join(LIB_DIR, 'giveaways');
export const GAMES_DIR = path.join(LIB_DIR, 'domains', 'games');
export const ENDPOINTS_DIR = path.join(TGC_DIR, 'endpoints');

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

export const SECRET_PATTERNS = [
  /app\d+:[A-Za-z0-9_-]{20,}/,
  /\b\d{8,12}:[A-Za-z0-9_-]{35,}\b/,
];

const SKIP_SECRET_REL = new Set([
  'scripts/import-lint.mjs',
  'tests/unit/hardening/s9.test.mjs',
]);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function walkJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkJsFiles(full));
    else if (entry.isFile() && /\.(?:m?js)$/.test(entry.name)) files.push(full);
  }
  return files.sort();
}

export function extractImportSpecifiers(source) {
  const specifiers = new Set();
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /(?:^|[\n;])\s*import\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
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

export function checkDomainIsolation(files) {
  const violations = [];
  for (const file of files) {
    const inGiveaways = isInside(GIVEAWAYS_DIR, file);
    const inGames = isInside(GAMES_DIR, file);
    if (!inGiveaways && !inGames) continue;
    const relFile = toPosix(path.relative(REPO_ROOT, file));
    const source = fs.readFileSync(file, 'utf8');
    for (const specifier of extractImportSpecifiers(source)) {
      if (!isRelativeSpecifier(specifier)) continue;
      const abs = path.resolve(path.dirname(file), specifier);
      if (inGiveaways && isInside(GAMES_DIR, abs)) {
        violations.push(`${relFile}: giveaways must not import games (${specifier})`);
      }
      if (inGames && !isInside(GAMES_DIR, abs)) {
        if (!isInside(LIB_DIR, abs) || !isAllowedGamesLibImport(abs)) {
          violations.push(`${relFile}: games imported disallowed ${specifier}`);
        }
      }
    }
  }
  return violations;
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

export function checkParseMode(files) {
  const violations = [];
  for (const file of files) {
    const rel = toPosix(path.relative(REPO_ROOT, file));
    if (rel.endsWith('lib/render/screens/catalog.js')) continue;
    const source = stripComments(fs.readFileSync(file, 'utf8'));
    if (/\bparse_mode\b/.test(source)) {
      violations.push(`${rel}: parse_mode is forbidden (L12 / SEC-07)`);
    }
  }
  return violations;
}

export function checkEndpointIdentity(files) {
  const violations = [];
  for (const file of files) {
    if (!isInside(ENDPOINTS_DIR, file)) continue;
    const rel = toPosix(path.relative(REPO_ROOT, file));
    const source = stripComments(fs.readFileSync(file, 'utf8'));
    if (/\binput\s*\.\s*user\b/.test(source) || /\binput\s*\.\s*from\b/.test(source)) {
      violations.push(`${rel}: endpoints must not read identity from input.user/from (SEC-02)`);
    }
  }
  return violations;
}

export function checkTimers(files) {
  const violations = [];
  for (const file of files) {
    const rel = toPosix(path.relative(REPO_ROOT, file));
    const source = stripComments(fs.readFileSync(file, 'utf8'));
    if (/\bsetTimeout\b|\bsetInterval\b/.test(source)) {
      violations.push(`${rel}: timers are forbidden (L1)`);
    }
  }
  return violations;
}

export function checkNpmImports(files) {
  const violations = [];
  for (const file of files) {
    const rel = toPosix(path.relative(REPO_ROOT, file));
    const source = fs.readFileSync(file, 'utf8');
    for (const specifier of extractImportSpecifiers(source)) {
      if (isRelativeSpecifier(specifier)) continue;
      if (specifier === 'sdk' || specifier.startsWith('sdk/')) continue;
      violations.push(`${rel}: npm/bare import "${specifier}" is forbidden at runtime (L7)`);
    }
  }
  return violations;
}

export function trackedFiles() {
  const proc = spawnSync('git', ['ls-files'], { cwd: REPO_ROOT, encoding: 'utf8' });
  if (proc.status !== 0) return [];
  return proc.stdout.split(/\r?\n/).filter(Boolean);
}

export function checkSecrets(files = trackedFiles()) {
  const violations = [];
  for (const rel of files) {
    if (SKIP_SECRET_REL.has(rel)) continue;
    if (rel.startsWith('spec/')) continue;
    const full = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
    const source = fs.readFileSync(full, 'utf8');
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.test(source)) {
        violations.push(`${rel}: possible token literal (SEC-01)`);
        break;
      }
    }
  }
  return violations;
}

export function checkSyntax(files) {
  const violations = [];
  for (const file of files) {
    const rel = toPosix(path.relative(REPO_ROOT, file));
    const proc = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (proc.status !== 0) {
      violations.push(`${rel}: syntax ${String(proc.stderr || proc.stdout).trim()}`);
    }
  }
  return violations;
}

export function checkAuditAppendOnly(files) {
  const violations = [];
  for (const file of files) {
    const rel = toPosix(path.relative(REPO_ROOT, file));
    const source = stripComments(fs.readFileSync(file, 'utf8'));
    if (/\bdb\.update\(\s*adminAudit\b/.test(source)) {
      violations.push(`${rel}: adminAudit is append-only (no db.update) (SEC-09)`);
    }
    if (/\bdb\.delete\(\s*adminAudit\b/.test(source)) {
      violations.push(`${rel}: adminAudit is append-only (no db.delete) (SEC-09)`);
    }
  }
  return violations;
}

export function checkNoForeignKeys(files) {
  const violations = [];
  for (const file of files) {
    const rel = toPosix(path.relative(REPO_ROOT, file));
    const source = stripComments(fs.readFileSync(file, 'utf8'));
    if (/\.references\s*\(/.test(source)) {
      violations.push(`${rel}: foreign keys are forbidden (L5)`);
    }
  }
  return violations;
}

export function runAllLints() {
  const tgcFiles = walkJsFiles(TGC_DIR);
  const violations = [
    ...checkDomainIsolation(tgcFiles),
    ...checkParseMode(tgcFiles),
    ...checkEndpointIdentity(tgcFiles),
    ...checkTimers(tgcFiles),
    ...checkNpmImports(tgcFiles),
    ...checkSecrets(),
    ...checkSyntax(tgcFiles),
    ...checkAuditAppendOnly(tgcFiles),
    ...checkNoForeignKeys(tgcFiles),
  ];
  return { files: tgcFiles.length, violations };
}

function main() {
  const { files, violations } = runAllLints();
  if (violations.length) {
    console.error(`[import-lint] FAILED (${violations.length} violation(s)):`);
    for (const violation of violations) console.error(`  - ${violation}`);
    process.exitCode = 1;
    return;
  }
  console.log(`[import-lint] OK: ${files} tgcloud module(s), full S9 families green`);
}

const invoked =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invoked) main();
