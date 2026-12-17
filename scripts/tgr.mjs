#!/usr/bin/env node
// L2/L3 module-run test driver (QA §2.2, tgr contract).
//
// Wraps `npx tgcloud run <module> '<json5 payload>'`, captures stdout and the
// returned JSON value, applies declarative assertion blocks from the test
// definition, and prints pass/fail + elapsed per test. With --record the run
// ledger is written to tests/results/<run-id>.json.
//
// Definition file: tests/l2/definitions.mjs — keyed by test ID (H-01 … E-10,
// K-12). Definition shape:
//   {
//     demo?: true,              // skipped by default once real cases exist
//     title: string,
//     module?: string,          // e.g. 'handlers/message'; omit for locale assertions
//     payload?: object,         // JSON5 args for tgcloud run
//     ctx?: object,             // optional --ctx payload (e.g. initData)
//     data?: object,            // extra assertion context values
//     assert?: Assertion[],     // see scripts/lib/harness.mjs
//     timeoutMs?: number,
//   }
//
// CLI: node scripts/tgr.mjs [--id <id[,id]>] [--demo] [--include-demo]
//      [--bail] [--record] [--run-id <id>] [--results-dir <dir>] [--list]

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  REPO_ROOT,
  loadDotEnv,
  makeRunId,
  parseRunOutput,
  runTgcloud,
  evaluateAssertions,
  stripAnsi,
} from './lib/harness.mjs';

const DEFINITIONS_FILE = path.join(REPO_ROOT, 'tests', 'l2', 'definitions.mjs');

function parseArgs(argv) {
  const options = {
    ids: [],
    demoOnly: false,
    includeDemo: false,
    bail: false,
    record: false,
    runId: null,
    resultsDir: path.join(REPO_ROOT, 'tests', 'results'),
    list: false,
  };
  const takeValue = (index, flag) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`${flag} requires a value`);
    }
    return value;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--id' || arg === '--test') {
      const value = takeValue(i++, arg);
      options.ids.push(...value.split(',').map((part) => part.trim()).filter(Boolean));
    } else if (arg === '--demo') {
      options.demoOnly = true;
    } else if (arg === '--include-demo') {
      options.includeDemo = true;
    } else if (arg === '--bail') {
      options.bail = true;
    } else if (arg === '--record') {
      options.record = true;
    } else if (arg === '--run-id') {
      options.runId = takeValue(i++, arg);
    } else if (arg === '--results-dir') {
      options.resultsDir = path.resolve(REPO_ROOT, takeValue(i++, arg));
    } else if (arg === '--list') {
      options.list = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/tgr.mjs [options]

Options:
  --id <id[,id]>        Run only the named test ID(s)
  --demo                Run only definitions marked demo: true
  --include-demo        Include demo definitions alongside real ones
  --bail                Stop after the first failing test
  --record              Write the run ledger to tests/results/<run-id>.json
  --run-id <id>         Use a specific run id
  --results-dir <dir>   Ledger directory (default: tests/results)
  --list                List registered definitions and exit`);
}

async function loadDefinitions() {
  if (!fs.existsSync(DEFINITIONS_FILE)) return {};
  const mod = await import(`${pathToFileURL(DEFINITIONS_FILE).href}?t=${Date.now()}`);
  const defs = mod.default ?? mod.definitions ?? {};
  if (!defs || typeof defs !== 'object' || Array.isArray(defs)) {
    throw new Error('tests/l2/definitions.mjs must export an object keyed by test ID');
  }
  return defs;
}

function normaliseDefinition(id, def) {
  if (!def || typeof def !== 'object' || Array.isArray(def)) {
    throw new Error(`definition ${id} must be an object`);
  }
  return {
    id,
    title: def.title ?? id,
    demo: def.demo === true,
    module: def.module,
    payload: def.payload,
    ctx: def.ctx,
    data: def.data,
    assert: def.assert ?? def.assertions,
    timeoutMs: def.timeoutMs,
  };
}

async function runTest(def) {
  const startedAt = Date.now();
  const errors = [];
  const context = { ...(def.data ?? {}), exitCode: 0, stdout: '', stderr: '', elapsedMs: 0 };
  let stdout = '';
  let stderr = '';
  let runElapsed = 0;
  let cliElapsedMs = null;

  if (def.module) {
    const payloadText =
      typeof def.payload === 'string' ? def.payload : JSON.stringify(def.payload ?? {});
    const args = ['run', def.module, payloadText];
    if (def.ctx !== undefined) {
      args.push('--ctx', typeof def.ctx === 'string' ? def.ctx : JSON.stringify(def.ctx));
    }
    const proc = await runTgcloud(args, { timeoutMs: def.timeoutMs ?? 120_000 });
    stdout = proc.stdout;
    stderr = proc.stderr;
    runElapsed = proc.elapsedMs;
    const parsed = parseRunOutput(stdout);
    cliElapsedMs = parsed.cliElapsedMs;
    Object.assign(context, {
      exitCode: proc.exitCode,
      stdout,
      stderr,
      elapsedMs: runElapsed,
      cliElapsedMs,
      result: parsed.result,
      resultRaw: parsed.raw,
      timedOut: proc.timedOut,
    });
    if (proc.timedOut) {
      errors.push(`module run timed out after ${def.timeoutMs ?? 120_000} ms`);
    } else if (proc.exitCode !== 0) {
      errors.push(
        `tgcloud run exited ${proc.exitCode}: ${stripAnsi(stderr || stdout).trim().split(/\r?\n/).slice(-3).join(' | ')}`,
      );
    } else if (!parsed.ok) {
      errors.push(`could not parse run result as JSON: ${parsed.parseError}`);
    }
  } else {
    context.elapsedMs = 0;
  }

  if (!errors.length) {
    const evalResult = evaluateAssertions(def.assert, context);
    if (!evalResult.ok) errors.push(...evalResult.failures);
  }

  const elapsedMs = Date.now() - startedAt;
  return {
    id: def.id,
    title: def.title,
    demo: def.demo,
    status: errors.length ? 'fail' : 'pass',
    elapsedMs,
    runElapsedMs: runElapsed,
    cliElapsedMs,
    error: errors.length ? errors.join('\n') : undefined,
  };
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[tgr] ${err.message}`);
    process.exit(2);
  }
  if (options.help) {
    printHelp();
    return;
  }

  const rawDefs = await loadDefinitions();
  const all = Object.entries(rawDefs).map(([id, def]) => normaliseDefinition(id, def));

  if (options.list) {
    if (!all.length) {
      console.warn('[tgr] No L2 definitions registered yet.');
      return;
    }
    for (const def of all) {
      console.log(`${def.demo ? '[demo] ' : ''}${def.id} — ${def.title}`);
    }
    return;
  }

  let selected;
  if (options.ids.length) {
    const wanted = new Set(options.ids);
    selected = all.filter((def) => wanted.has(def.id));
    const known = new Set(all.map((def) => def.id));
    const missing = options.ids.filter((id) => !known.has(id));
    if (missing.length) {
      console.error(`[tgr] Unknown test ID(s): ${missing.join(', ')}`);
      process.exit(2);
    }
  } else if (options.demoOnly) {
    selected = all.filter((def) => def.demo);
  } else if (options.includeDemo) {
    selected = all;
  } else {
    const real = all.filter((def) => !def.demo);
    if (real.length) {
      const skippedDemos = all.length - real.length;
      if (skippedDemos > 0) {
        console.log(
          `[tgr] Skipping ${skippedDemos} demo definition(s) (demo: true) — real definitions are registered.`,
        );
      }
      selected = real;
    } else {
      selected = all;
    }
  }

  if (!selected.length) {
    console.warn('[tgr] No L2 definitions selected — treating as green (real cases are added per phase).');
    return;
  }

  const runId = options.runId ?? makeRunId('tgr');
  const startedAt = new Date();
  const results = [];
  let bailTriggered = false;

  for (const def of selected) {
    const result = await runTest(def);
    results.push(result);
    const marker = result.status === 'pass' ? 'PASS' : 'FAIL';
    const tag = result.demo ? ' [demo]' : '';
    console.log(`${marker} ${result.id}${tag} — ${result.title} (${result.elapsedMs} ms)`);
    if (result.error) {
      for (const line of result.error.split('\n')) console.log(`     ${line}`);
    }
    if (result.status === 'fail' && options.bail) {
      bailTriggered = true;
      break;
    }
  }

  const finishedAt = new Date();
  const failed = results.filter((r) => r.status === 'fail').length;
  const passed = results.length - failed;
  const elapsedMs = finishedAt.getTime() - startedAt.getTime();
  const notRun = selected.length - results.length;

  console.log(
    `[tgr] ${passed} passed, ${failed} failed${notRun ? `, ${notRun} not run` : ''} in ${elapsedMs} ms — run ${runId}`,
  );

  if (options.record) {
    fs.mkdirSync(options.resultsDir, { recursive: true });
    const ledger = {
      tool: 'tgr',
      runId,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      elapsedMs,
      bail: options.bail,
      bailTriggered,
      summary: {
        total: selected.length,
        ran: results.length,
        passed,
        failed,
        notRun,
      },
      tests: results,
    };
    const ledgerPath = path.join(options.resultsDir, `${runId}.json`);
    fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
    console.log(`[tgr] Ledger written: ${path.relative(REPO_ROOT, ledgerPath)}`);
  }

  if (failed > 0) process.exit(1);
}

loadDotEnv();
main().catch((err) => {
  console.error(`[tgr] Error: ${err?.stack ?? err}`);
  process.exit(1);
});
