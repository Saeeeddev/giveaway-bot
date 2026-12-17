#!/usr/bin/env node
// L4 load/scale driver scaffold (QA §2.2, §8).
//
// Fires concurrent `npx tgcloud run <module> '<payload>'` invocations with a
// concurrency knob. Scenarios are registered in tests/l4/scenarios.mjs and are
// added in Phase 10 (S-01..S-08); an ad-hoc single-payload mode is also
// available for early probing:
//
//   node scripts/loadgen.mjs --module handlers/callback_query \
//     --payload '{ callback_query: { id: "1", data: "menu:giveaways" } }' \
//     --count 20 --concurrency 5
//
// Scenario shape:
//   { title, module, payload, count, concurrency, buildPayload?(index, ctx) }

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import JSON5 from 'json5';
import {
  REPO_ROOT,
  loadDotEnv,
  makeRunId,
  parseRunOutput,
  runTgcloud,
  stripAnsi,
} from './lib/harness.mjs';

export const SCENARIOS_FILE = path.join(REPO_ROOT, 'tests', 'l4', 'scenarios.mjs');
const DEFAULT_CONCURRENCY = 5;
const DEFAULT_TIMEOUT_MS = 120_000;

export function validateConcurrency(value) {
  if (!Number.isInteger(value) || value < 1 || value > 10_000) {
    throw new Error(`concurrency must be an integer between 1 and 10000 (got ${value})`);
  }
  return value;
}

/** Run `worker(item, index)` over items with at most `concurrency` in flight. */
export async function runPool(items, concurrency, worker) {
  validateConcurrency(concurrency);
  const results = new Array(items.length);
  let next = 0;
  let active = 0;
  let maxActive = 0;

  async function lane() {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      active++;
      if (active > maxActive) maxActive = active;
      try {
        results[index] = await worker(items[index], index);
      } finally {
        active--;
      }
    }
  }

  const laneCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: laneCount }, () => lane()));
  return { results, maxActive };
}

/** Deterministic PRNG for repeatable load payloads (same seed → same plan). */
export function createSeedRandom(seed) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function stripForError(text) {
  const lines = stripAnsi(text ?? '').trim().split(/\r?\n/).filter(Boolean);
  return lines.slice(-2).join(' | ');
}

export async function executeScenario(scenario, options = {}) {
  const {
    seed = 1,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    env = process.env,
  } = options;
  const moduleName = scenario.module;
  if (typeof moduleName !== 'string' || !moduleName) {
    throw new Error(`scenario "${scenario.id}" requires a module`);
  }
  const payloads = Array.isArray(scenario.payloads) ? scenario.payloads : null;
  const count = scenario.count ?? payloads?.length ?? 1;
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`scenario "${scenario.id}" count must be a non-negative integer`);
  }
  const concurrency = validateConcurrency(
    scenario.concurrency ?? options.concurrency ?? DEFAULT_CONCURRENCY,
  );

  const items = Array.from({ length: count }, (_, index) => {
    if (typeof scenario.buildPayload === 'function') {
      return scenario.buildPayload(index, { seed, count, scenario: scenario.id });
    }
    if (payloads) return payloads[index % payloads.length];
    return scenario.payload ?? {};
  });

  const startedAt = Date.now();
  const { results: invocations, maxActive } = await runPool(items, concurrency, async (payload, index) => {
    const payloadText = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const proc = await runTgcloud(['run', moduleName, payloadText], { timeoutMs, env });
    const parsed = parseRunOutput(proc.stdout);
    let ok = proc.ok && parsed.ok;
    let error;
    if (!proc.ok) {
      error = `exit ${proc.exitCode}${proc.timedOut ? ' (timed out)' : ''}: ${stripForError(proc.stderr || proc.stdout)}`;
    } else if (!parsed.ok) {
      error = `unparseable result: ${parsed.parseError}`;
      ok = false;
    }
    return {
      index,
      ok,
      exitCode: proc.exitCode,
      elapsedMs: proc.elapsedMs,
      cliElapsedMs: parsed.cliElapsedMs,
      error,
    };
  });

  const okCount = invocations.filter((item) => item.ok).length;
  const failedCount = count - okCount;
  return {
    id: scenario.id,
    title: scenario.title ?? scenario.id,
    module: moduleName,
    seed,
    count,
    concurrency,
    maxActive,
    elapsedMs: Date.now() - startedAt,
    summary: { total: count, ok: okCount, failed: failedCount },
    failures: invocations
      .filter((item) => !item.ok)
      .slice(0, 20)
      .map((item) => ({ index: item.index, error: item.error })),
    invocations,
  };
}

async function loadScenarios() {
  if (!fs.existsSync(SCENARIOS_FILE)) return new Map();
  const mod = await import(`${pathToFileURL(SCENARIOS_FILE).href}?t=${Date.now()}`);
  const defs = mod.default ?? mod.scenarios ?? {};
  const map = new Map();
  if (Array.isArray(defs)) {
    for (const scenario of defs) {
      if (!scenario || typeof scenario.id !== 'string') {
        throw new Error('array scenario entries must have an "id" string');
      }
      map.set(scenario.id, { ...scenario });
    }
  } else if (defs && typeof defs === 'object') {
    for (const [id, scenario] of Object.entries(defs)) {
      map.set(id, { ...scenario, id });
    }
  } else if (defs !== null && defs !== undefined) {
    throw new Error('scenarios must be an object keyed by id or an array');
  }
  return map;
}

async function runSelfCheck() {
  const items = Array.from({ length: 10 }, (_, index) => index);
  let active = 0;
  let peak = 0;
  const { results, maxActive } = await runPool(items, 3, async (item) => {
    active++;
    if (active > peak) peak = active;
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return item * 2;
  });
  const failures = [];
  if (results.length !== items.length) failures.push('pool did not return every result');
  if (results.some((value, index) => value !== index * 2)) {
    failures.push('pool results are not in input order');
  }
  if (maxActive > 3) failures.push(`pool exceeded concurrency cap (${maxActive} > 3)`);
  if (peak > 3) failures.push(`worker observed concurrency ${peak} > 3`);
  if (maxActive < 2) failures.push('pool did not run concurrently');
  if (failures.length) {
    console.error('[loadgen] self-check FAILED:', failures.join('; '));
    process.exit(1);
  }
  console.log(`[loadgen] self-check passed: ${items.length} items, concurrency cap 3, peak ${peak}`);
}

function parseArgs(argv) {
  const options = {
    scenarioIds: [],
    list: false,
    selfCheck: false,
    module: null,
    payload: null,
    count: null,
    concurrency: null,
    seed: 1,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    record: false,
    resultsDir: path.join(REPO_ROOT, 'tests', 'results'),
    help: false,
  };
  const take = (index, flag) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`${flag} requires a value`);
    }
    return value;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list') options.list = true;
    else if (arg === '--self-check') options.selfCheck = true;
    else if (arg === '--record') options.record = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--scenario' || arg === '--id') {
      options.scenarioIds.push(
        ...take(i++, arg).split(',').map((part) => part.trim()).filter(Boolean),
      );
    } else if (arg === '--module') {
      options.module = take(i++, arg);
    } else if (arg === '--payload') {
      const raw = take(i++, arg);
      try {
        options.payload = JSON5.parse(raw);
      } catch (err) {
        throw new Error(`invalid --payload JSON5: ${err.message}`);
      }
    } else if (arg === '--count') {
      const value = Number(take(i++, arg));
      if (!Number.isInteger(value) || value < 0) throw new Error('--count must be a non-negative integer');
      options.count = value;
    } else if (arg === '--concurrency') {
      options.concurrency = validateConcurrency(Number(take(i++, arg)));
    } else if (arg === '--seed') {
      const value = Number(take(i++, arg));
      if (!Number.isInteger(value)) throw new Error('--seed must be an integer');
      options.seed = value;
    } else if (arg === '--timeout-ms') {
      const value = Number(take(i++, arg));
      if (!Number.isFinite(value) || value <= 0) throw new Error('--timeout-ms must be > 0');
      options.timeoutMs = value;
    } else if (arg === '--results-dir') {
      options.resultsDir = path.resolve(REPO_ROOT, take(i++, arg));
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/loadgen.mjs [options]

Scenario mode (tests/l4/scenarios.mjs, added in Phase 10):
  --list                    List registered scenarios
  --scenario <id[,id]>      Run only the named scenario(s)

Ad-hoc mode:
  --module <module>         e.g. handlers/callback_query
  --payload <json5>         JSON5 payload passed to tgcloud run
  --count <n>               Number of invocations (default 1)
  --concurrency <n>         Max simultaneous invocations (default ${DEFAULT_CONCURRENCY})
  --seed <n>                Seed exposed to buildPayload (default 1)
  --timeout-ms <n>          Per-invocation timeout (default ${DEFAULT_TIMEOUT_MS})

Other:
  --record                  Write a run ledger to tests/results/<run-id>.json
  --results-dir <dir>       Ledger directory (default tests/results)
  --self-check              Prove the concurrency pool without staging access
  --help                    Show this help`);
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[loadgen] ${err.message}`);
    process.exit(2);
  }
  if (options.help) {
    printHelp();
    return;
  }
  if (options.selfCheck) {
    await runSelfCheck();
    return;
  }

  const registered = await loadScenarios();
  if (options.list) {
    if (!registered.size) {
      console.warn('[loadgen] No L4 scenarios registered yet (tests/l4/scenarios.mjs absent or empty).');
      return;
    }
    for (const scenario of registered.values()) {
      console.log(`${scenario.id} — ${scenario.title ?? scenario.id} (${scenario.module ?? 'no module'})`);
    }
    return;
  }

  const selected = [];
  if (options.module) {
    selected.push({
      id: 'adhoc',
      title: `ad-hoc ${options.module}`,
      module: options.module,
      payload: options.payload ?? {},
      count: options.count ?? 1,
      concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
    });
  } else {
    if (!registered.size) {
      console.warn(
        '[loadgen] No L4 load scenarios registered yet (tests/l4/scenarios.mjs absent or empty); ' +
          'scenarios are added in Phase 10. Use --module/--payload for an ad-hoc probe.',
      );
      return;
    }
    let scenarios = [...registered.values()];
    if (options.scenarioIds.length) {
      const wanted = new Set(options.scenarioIds);
      const missing = options.scenarioIds.filter((id) => !registered.has(id));
      if (missing.length) {
        console.error(`[loadgen] Unknown scenario id(s): ${missing.join(', ')}`);
        process.exit(2);
      }
      scenarios = scenarios.filter((scenario) => wanted.has(scenario.id));
    }
    for (const scenario of scenarios) selected.push(scenario);
  }

  loadDotEnv();
  const runId = makeRunId('loadgen');
  const startedAt = new Date();
  const reports = [];
  let totalFailed = 0;

  for (const scenario of selected) {
    const report = await executeScenario(scenario, {
      seed: options.seed,
      timeoutMs: options.timeoutMs,
      concurrency: options.concurrency ?? undefined,
    });
    reports.push(report);
    totalFailed += report.summary.failed;
    console.log(
      `${report.summary.failed ? 'FAIL' : 'PASS'} ${report.id} — ${report.title}: ` +
        `${report.summary.ok}/${report.summary.total} ok, concurrency ${report.concurrency} ` +
        `(peak ${report.maxActive}), ${report.elapsedMs} ms`,
    );
    for (const failure of report.failures) {
      console.log(`     #${failure.index}: ${failure.error}`);
    }
  }

  const finishedAt = new Date();
  const elapsedMs = finishedAt.getTime() - startedAt.getTime();
  const ledger = {
    tool: 'loadgen',
    runId,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    elapsedMs,
    seed: options.seed,
    summary: {
      scenarios: reports.length,
      total: reports.reduce((sum, report) => sum + report.summary.total, 0),
      ok: reports.reduce((sum, report) => sum + report.summary.ok, 0),
      failed: totalFailed,
    },
    scenarios: reports.map((report) => ({
      id: report.id,
      title: report.title,
      module: report.module,
      seed: report.seed,
      count: report.count,
      concurrency: report.concurrency,
      maxActive: report.maxActive,
      elapsedMs: report.elapsedMs,
      summary: report.summary,
      failures: report.failures,
      invocations: report.invocations,
    })),
  };

  if (options.record) {
    fs.mkdirSync(options.resultsDir, { recursive: true });
    const ledgerPath = path.join(options.resultsDir, `${runId}.json`);
    fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    console.log(`[loadgen] Ledger written: ${path.relative(REPO_ROOT, ledgerPath)}`);
  }

  if (totalFailed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(`[loadgen] Error: ${err?.stack ?? err}`);
  process.exit(1);
});
