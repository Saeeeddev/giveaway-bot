#!/usr/bin/env node
// L1 unit-test runner (QA §2.2): runs node:test suites under tests/unit/ with
// --experimental-test-coverage. Empty suite = green with a warning (suites
// arrive from task 1.2 onward).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UNIT_DIR = path.join(REPO_ROOT, 'tests', 'unit');

function isTestFile(name) {
  return (
    /\.test\.(?:mjs|cjs|js)$/.test(name) ||
    /(?:^|[._-])test-(?:.+)?\.(?:mjs|cjs|js)$/.test(name) ||
    /(?:^|[._-])[^.]*[-_]test\.(?:mjs|cjs|js)$/.test(name)
  );
}

function findTestFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findTestFiles(full));
    } else if (entry.isFile() && isTestFile(entry.name)) {
      found.push(full);
    }
  }
  return found.sort();
}

const testFiles = findTestFiles(UNIT_DIR);

if (testFiles.length === 0) {
  console.warn(
    '[test-unit] No test files found under tests/unit/ — treating the empty suite as green (unit suites are added from task 1.2 onward).',
  );
  process.exit(0);
}

const relativeFiles = testFiles.map((file) => path.relative(REPO_ROOT, file));
console.log(
  `[test-unit] Running ${relativeFiles.length} test file(s) with --experimental-test-coverage`,
);

const result = spawnSync(
  process.execPath,
  ['--test', '--experimental-test-coverage', ...relativeFiles],
  { cwd: REPO_ROOT, stdio: 'inherit' },
);

if (result.error) {
  console.error(`[test-unit] Failed to start node --test: ${result.error.message}`);
  process.exit(1);
}
if (result.signal) {
  console.error(`[test-unit] Test run terminated by signal ${result.signal}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
