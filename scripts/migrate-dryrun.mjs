#!/usr/bin/env node
// Post-deploy schema drift gate (QA §2.2).
//
// Runs `npx tgcloud migrate --dry-run` against the linked staging bot and
// fails if ANY schema change is pending (or if the local schema diverges from
// what is deployed), proving the deployed schema matches the live DB.
// Equivalent to: node scripts/migrate-dryrun.mjs [--self-check]

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  loadDotEnv,
  runTgcloud,
  stripAnsi,
} from './lib/harness.mjs';

export const PENDING_MARKERS = ['Schema out of sync', 'dry-run — nothing was applied'];
export const IN_SYNC_MARKER = 'No schema changes';
export const LOCAL_DIVERGENCE_MARKER = "differs from what's deployed";

/** Classify `tgcloud migrate --dry-run` output. Exported for the self-check. */
export function classifyMigrateOutput(rawOutput) {
  const text = stripAnsi(rawOutput ?? '');
  const pendingMatch = /Schema out of sync\s+[—–-]\s+(\d+)\s+change/.exec(text);
  const pending =
    pendingMatch !== null || PENDING_MARKERS.some((marker) => text.includes(marker));
  const inSync = text.includes(IN_SYNC_MARKER);
  const localDivergence = text.includes(LOCAL_DIVERGENCE_MARKER);
  return {
    inSync,
    pending,
    pendingCount: pendingMatch ? Number(pendingMatch[1]) : null,
    localDivergence,
    clean: inSync && !pending && !localDivergence,
  };
}

function runSelfCheck() {
  const clean = classifyMigrateOutput(
    'No schema changes. Database is in sync with the deployed tgcloud/schema.js.',
  );
  const pending = classifyMigrateOutput(
    'Schema out of sync — 2 changes:\n  + add column foo\n(dry-run — nothing was applied)',
  );
  const divergence = classifyMigrateOutput(
    '\nWarning: Your local tgcloud/schema.js differs from what\'s deployed.\n' +
      'No schema changes. Database is in sync with the deployed tgcloud/schema.js.',
  );
  const failures = [];
  if (!clean.clean) failures.push('clean output classified as failure');
  if (!pending.pending || pending.clean) failures.push('pending output not classified as failure');
  if (pending.pendingCount !== 2) failures.push('pending count not parsed');
  if (!divergence.localDivergence || divergence.clean) {
    failures.push('local divergence not classified as failure');
  }
  if (failures.length) {
    console.error(`[migrate-dryrun] self-check FAILED: ${failures.join('; ')}`);
    process.exit(1);
  }
  console.log('[migrate-dryrun] self-check passed: clean/pending/divergence classification');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Usage: node scripts/migrate-dryrun.mjs [--self-check]

Runs \`npx tgcloud migrate --dry-run\` on staging and exits non-zero when any
schema change is pending or the local schema differs from the deployed one.`);
    return;
  }
  if (args.includes('--self-check')) {
    runSelfCheck();
    return;
  }
  if (args.length) {
    console.error(`[migrate-dryrun] unknown option: ${args[0]}`);
    process.exit(2);
  }

  loadDotEnv();
  const proc = await runTgcloud(['migrate', '--dry-run'], { timeoutMs: 120_000 });
  const combined = `${proc.stdout}\n${proc.stderr}`;
  const cleanText = stripAnsi(combined).trim();

  if (proc.timedOut) {
    console.error('[migrate-dryrun] FAIL: tgcloud migrate --dry-run timed out');
    process.exit(1);
  }
  if (proc.exitCode !== 0) {
    console.error(`[migrate-dryrun] FAIL: tgcloud migrate --dry-run exited ${proc.exitCode}`);
    if (cleanText) console.error(cleanText.split(/\r?\n/).slice(-6).join('\n'));
    process.exit(1);
  }

  const status = classifyMigrateOutput(combined);
  if (status.pending) {
    const countText = status.pendingCount != null ? ` (${status.pendingCount} change(s))` : '';
    console.error(`[migrate-dryrun] FAIL: pending schema changes on staging${countText}`);
    if (cleanText) console.error(cleanText.split(/\r?\n/).slice(-12).join('\n'));
    process.exit(1);
  }
  if (status.localDivergence) {
    console.error(
      '[migrate-dryrun] FAIL: local tgcloud/schema.js differs from what is deployed — push first',
    );
    if (cleanText) console.error(cleanText.split(/\r?\n/).slice(-6).join('\n'));
    process.exit(1);
  }
  if (!status.inSync) {
    console.error('[migrate-dryrun] FAIL: unexpected migrate --dry-run output');
    if (cleanText) console.error(cleanText.split(/\r?\n/).slice(-6).join('\n'));
    process.exit(1);
  }

  console.log(`[migrate-dryrun] OK: no pending schema changes on staging (${proc.elapsedMs} ms)`);
}

const invoked =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invoked) {
  main().catch((err) => {
    console.error(`[migrate-dryrun] Error: ${err?.stack ?? err}`);
    process.exit(1);
  });
}
