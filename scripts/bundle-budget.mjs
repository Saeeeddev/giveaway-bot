#!/usr/bin/env node
// Mini App gzip budget (spec §12.4; QA §9.1): dist/assets/*.js ≤ 150 KB gzipped;
// no /api/ in the static build.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { REPO_ROOT } from './lib/harness.mjs';

const DIST = path.join(REPO_ROOT, 'dist');
const LIMIT = 150 * 1024;

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

if (!fs.existsSync(DIST)) {
  console.error('[bundle-budget] dist/ missing — run the Mini App build first');
  process.exit(1);
}

const files = walk(DIST);
if (files.some((file) => path.relative(DIST, file).split(path.sep)[0] === 'api')) {
  console.error('[bundle-budget] static build must not contain api/');
  process.exit(1);
}

const js = files.filter((file) => file.endsWith('.js') && path.relative(DIST, file).startsWith(`assets${path.sep}`));
if (js.length === 0) {
  console.error('[bundle-budget] no hashed JS under dist/assets');
  process.exit(1);
}

let total = 0;
for (const file of js) {
  const gz = zlib.gzipSync(fs.readFileSync(file));
  total += gz.length;
  console.log(`[bundle-budget] ${path.relative(DIST, file)} gzip ${gz.length} bytes`);
}

if (total > LIMIT) {
  console.error(`[bundle-budget] gzip JS ${total} > ${LIMIT}`);
  process.exit(1);
}

const index = path.join(DIST, 'index.html');
if (!fs.existsSync(index)) {
  console.error('[bundle-budget] dist/index.html missing (spa:true)');
  process.exit(1);
}

console.log(`[bundle-budget] ok gzip JS ${total} ≤ ${LIMIT}`);
