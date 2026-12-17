#!/usr/bin/env node
// L3 end-to-end journey driver scaffold (QA §2.2).
//
// Journeys are step lists of the form "send X → expect screen Y contains
// block Z". The journey script is driven against the staging bot through its
// dev-only `/q <script>` harness route on handlers/message (that route lands in
// task 2.1). This task ships journey registration + the assertion engine;
// journeys are added per phase in tests/l3/journeys.mjs:
//
//   export default {
//     'F-01': {
//       title: 'Fresh user opens /start',
//       steps: [
//         { send: '/start', expect: { screen: 'main_menu', contains: ['Main Menu'] } },
//       ],
//     },
//   }
//
// CLI:
//   node scripts/drive-bot.mjs [--list] [--journey <id[,id]>] [--bail]
//   node scripts/drive-bot.mjs --self-check   (engine proof, no staging access)

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  REPO_ROOT,
  evaluateAssertions,
  loadDotEnv,
  parseRunOutput,
  runTgcloud,
  stripAnsi,
} from './lib/harness.mjs';

export const JOURNEYS_FILE = path.join(REPO_ROOT, 'tests', 'l3', 'journeys.mjs');
export const DEFAULT_TESTER_ID = 9_000_000_001;

export function normaliseStep(step, index) {
  const where = `step #${index + 1}`;
  if (typeof step === 'string') {
    return { action: 'send', text: step, expect: {} };
  }
  if (!step || typeof step !== 'object' || Array.isArray(step)) {
    throw new Error(`${where} must be a string or an object`);
  }
  const expect = step.expect ?? step.assert ?? {};
  if (step.send !== undefined) {
    if (typeof step.send !== 'string') {
      throw new Error(`${where}: "send" must be a string`);
    }
    return { action: 'send', text: step.send, expect, lang: step.lang };
  }
  if (step.callback !== undefined || step.callbackData !== undefined) {
    const data = step.callback ?? step.callbackData;
    if (typeof data !== 'string') {
      throw new Error(`${where}: "callback" must be a string`);
    }
    return { action: 'callback', data, expect, lang: step.lang };
  }
  if (typeof step.action === 'string') {
    return { ...step, expect };
  }
  throw new Error(`${where} must define "send" or "callback"`);
}

export function normaliseJourney(id, journey) {
  if (!journey || typeof journey !== 'object' || Array.isArray(journey)) {
    throw new Error(`journey "${id}" must be an object`);
  }
  if (!Array.isArray(journey.steps)) {
    throw new Error(`journey "${id}" must define a steps array`);
  }
  return {
    id,
    title: journey.title ?? id,
    tester: journey.tester ?? null,
    steps: journey.steps.map(normaliseStep),
  };
}

export class JourneyRegistry {
  constructor() {
    this.journeys = new Map();
  }

  register(id, journey) {
    if (typeof id !== 'string' || !id) throw new Error('journey id must be a string');
    if (this.journeys.has(id)) throw new Error(`journey "${id}" is already registered`);
    this.journeys.set(id, normaliseJourney(id, journey));
    return this;
  }

  registerAll(definitions) {
    if (Array.isArray(definitions)) {
      for (const journey of definitions) {
        if (!journey || typeof journey !== 'object' || typeof journey.id !== 'string') {
          throw new Error('array journey entries must have an "id" string');
        }
        this.register(journey.id, journey);
      }
    } else if (definitions && typeof definitions === 'object') {
      for (const [id, journey] of Object.entries(definitions)) {
        this.register(id, journey);
      }
    } else if (definitions !== undefined && definitions !== null) {
      throw new Error('journeys must be an object keyed by id or an array');
    }
    return this;
  }

  list() {
    return [...this.journeys.values()];
  }

  get(id) {
    return this.journeys.get(id);
  }
}

function serialise(value) {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return String(value);
  }
}

function extractScreen(response) {
  if (!response || typeof response !== 'object') return undefined;
  return (
    response.screen ??
    response.result?.screen ??
    response.result?.meta?.screen ??
    response.meta?.screen
  );
}

function responseContext(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)) {
    return { response, result: response };
  }
  const base = { ...response, response };
  if (Object.prototype.hasOwnProperty.call(response, 'result')) return base;
  return { ...base, result: response };
}

/**
 * Evaluate a step's `expect` block against the response returned by the /q
 * transport.
 *
 * Supported forms:
 *   { screen: 'main_menu', contains: ['block text', ...], notContains: [...] }
 *   { path: 'result.blocks.0.text', equals: '...' }   (delegates to harness ops)
 *   { assert: [{ op: 'equals', path: '...', expected: ... }] }
 */
export function evaluateExpectation(expect, response, options = {}) {
  if (expect === undefined || expect === null) return { ok: true, failures: [] };
  const failures = [];

  if (Array.isArray(expect)) {
    const evalResult = evaluateAssertions(expect, responseContext(response), options);
    return { ok: evalResult.ok, failures: evalResult.failures };
  }
  if (typeof expect !== 'object') {
    return { ok: false, failures: ['expect must be an object or assertion array'] };
  }

  const responseText = serialise(response);

  if (expect.screen !== undefined) {
    const actualScreen = extractScreen(response);
    if (actualScreen !== expect.screen) {
      failures.push(
        `expected screen ${JSON.stringify(expect.screen)}, got ${JSON.stringify(actualScreen)}`,
      );
    }
  }

  const checkWholeResponseContains = (field, shouldContain) => {
    const raw = expect[field];
    if (raw === undefined) return;
    const needles = Array.isArray(raw) ? raw : [raw];
    const texts = needles.map((needle) => serialise(needle));
    const matching = texts.filter((text) => responseText.includes(text));
    if (shouldContain && matching.length !== texts.length) {
      const missing = texts.filter((text) => !responseText.includes(text));
      failures.push(`missing ${missing.map((text) => JSON.stringify(text)).join(', ')}`);
    }
    if (!shouldContain && matching.length) {
      failures.push(`unexpected ${matching.map((text) => JSON.stringify(text)).join(', ')}`);
    }
  };

  // Plain `contains`/`notContains` checks the serialized response; when a
  // path/op is present they instead act as harness assertion blocks below.
  let op = expect.op;
  if (!op) {
    if (expect.equals !== undefined) op = 'equals';
    else if (expect.notEquals !== undefined) op = 'notEquals';
    else if (expect.truthy !== undefined) op = 'truthy';
    else if (expect.falsy !== undefined) op = 'falsy';
    else if (expect.exists !== undefined) op = 'exists';
    else if (expect.length !== undefined) op = 'length';
    else if (expect.match !== undefined || expect.pattern !== undefined) op = 'match';
    else if (expect.path !== undefined && expect.contains !== undefined) op = 'contains';
    else if (expect.path !== undefined && expect.notContains !== undefined) op = 'notContains';
  }

  if (!op && expect.path === undefined) {
    checkWholeResponseContains('contains', true);
    checkWholeResponseContains('notContains', false);
    checkWholeResponseContains('excludes', false);
  } else if (op === undefined) {
    checkWholeResponseContains('excludes', false);
  }

  if (op) {
    const block = {
      op,
      path: expect.path,
      expected:
        expect.expected ??
        expect.equals ??
        (op === 'length' ? expect.length : op === 'truthy' ? true : undefined),
      value: expect.value ?? expect.contains ?? expect.notContains,
      nonEmpty: expect.nonEmpty,
      pattern: expect.pattern ?? expect.match,
      flags: expect.flags,
    };
    if (expect.path === undefined) block.actual = expect.actual;
    const evalResult = evaluateAssertions([block], responseContext(response), options);
    failures.push(...evalResult.failures);
  }

  if (expect.assert !== undefined) {
    const assertions = Array.isArray(expect.assert) ? expect.assert : [expect.assert];
    const evalResult = evaluateAssertions(assertions, responseContext(response), options);
    failures.push(...evalResult.failures);
  }

  return { ok: failures.length === 0, failures };
}

/**
 * Default transport: sends `/q <step JSON>` to handlers/message on staging via
 * `tgcloud run`. Requires the dev-only /q route added in task 2.1; RESTRICTED
 * to staging by that route's STAGE guard.
 */
export function createStagingTransport(options = {}) {
  const {
    testerId = DEFAULT_TESTER_ID,
    chatId = testerId,
    timeoutMs = 120_000,
  } = options;
  let messageId = 1;

  return {
    async send(step) {
      const script =
        step.action === 'callback'
          ? { action: 'callback', data: step.data }
          : { action: 'send', text: step.text };
      const payload = {
        message_id: messageId++,
        chat: { id: chatId, type: 'private' },
        from: {
          id: testerId,
          is_bot: false,
          first_name: 'QA',
          language_code: step.lang ?? 'en',
        },
        date: Math.floor(Date.now() / 1000),
        text: `/q ${JSON.stringify(script)}`,
      };
      const proc = await runTgcloud(['run', 'handlers/message', JSON.stringify(payload)], {
        timeoutMs,
      });
      const parsed = parseRunOutput(proc.stdout);
      if (!proc.ok) {
        const detail = stripAnsi(proc.stderr || proc.stdout).trim();
        throw new Error(
          `tgcloud run handlers/message failed (exit ${proc.exitCode})${detail ? `: ${detail.split('\n').slice(-2).join(' | ')}` : ''}`,
        );
      }
      if (!parsed.ok) {
        throw new Error(`could not parse /q response: ${parsed.parseError}`);
      }
      return parsed.result;
    },
  };
}

/**
 * Run one journey through the transport and evaluate each step's expectations.
 */
export async function runJourney(journey, transport, options = {}) {
  const normalised = normaliseJourney(journey.id ?? 'journey', journey);
  const startedAt = Date.now();
  const steps = [];
  let failed = 0;

  for (let i = 0; i < normalised.steps.length; i++) {
    const step = normalised.steps[i];
    const stepStarted = Date.now();
    const stepResult = { index: i + 1, action: step.action, status: 'pass', elapsedMs: 0 };

    try {
      const response = await transport.send(step);
      const evaluation = evaluateExpectation(step.expect, response, options);
      if (!evaluation.ok) {
        stepResult.status = 'fail';
        stepResult.errors = evaluation.failures;
      }
    } catch (err) {
      stepResult.status = 'fail';
      stepResult.errors = [err?.message ?? String(err)];
    }
    stepResult.elapsedMs = Date.now() - stepStarted;
    steps.push(stepResult);
    if (stepResult.status === 'fail') {
      failed++;
      if (options.bail) break;
    }
  }

  const notRun = normalised.steps.length - steps.length;
  return {
    id: normalised.id,
    title: normalised.title,
    status: failed ? 'fail' : 'pass',
    elapsedMs: Date.now() - startedAt,
    steps,
    failures: steps.flatMap((step) =>
      (step.errors ?? []).map((error) => `step #${step.index}: ${error}`),
    ),
    notRun,
  };
}

function stepDescription(step) {
  if (step.action === 'callback') return `tap callback ${JSON.stringify(step.data)}`;
  return `send ${JSON.stringify(step.text)}`;
}

async function runSelfCheck() {
  const registry = new JourneyRegistry();
  registry.register('SELF-CHECK-01', {
    title: 'assertion engine smoke test',
    steps: [
      {
        send: '/start',
        expect: { screen: 'main_menu', contains: ['Main Menu', 'Create a game'] },
      },
      {
        send: '/help',
        expect: { assert: [{ op: 'contains', path: 'result.blocks', value: 'Commands' }] },
      },
    ],
  });

  const journey = registry.get('SELF-CHECK-01');
  const fakeTransport = {
    async send(step) {
      if (step.action === 'send' && step.text === '/start') {
        return {
          screen: 'main_menu',
          blocks: [{ type: 'paragraph', text: 'Main Menu' }, { text: 'Create a game' }],
        };
      }
      return { result: { blocks: [{ text: 'Commands' }] } };
    },
  };

  const positive = evaluateExpectation(
    { screen: 'main_menu', contains: ['Main Menu'] },
    { screen: 'main_menu', blocks: [{ text: 'Main Menu' }] },
  );
  const negative = evaluateExpectation(
    { screen: 'main_menu', contains: ['definitely absent'] },
    { screen: 'main_menu', blocks: [{ text: 'Main Menu' }] },
    { rootDir: REPO_ROOT },
  );
  const journeyResult = await runJourney(journey, fakeTransport);

  const failures = [];
  if (!positive.ok) failures.push('positive expectation unexpectedly failed');
  if (negative.ok) failures.push('negative expectation unexpectedly passed');
  if (journey.steps.length !== 2) failures.push('registry did not preserve steps');
  if (journeyResult.status !== 'pass') {
    failures.push(`fixture journey failed: ${journeyResult.failures.join('; ')}`);
  }

  if (failures.length) {
    console.error('[drive-bot] self-check FAILED:', failures.join('; '));
    process.exit(1);
  }
  console.log(
    `[drive-bot] self-check passed: ${registry.list().length} fixture journey, ` +
      `${journey.steps.map(stepDescription).join(' → ')}`,
  );
}

async function loadJourneys() {
  if (!fs.existsSync(JOURNEYS_FILE)) return new JourneyRegistry();
  const mod = await import(`${pathToFileURL(JOURNEYS_FILE).href}?t=${Date.now()}`);
  const defs = mod.default ?? mod.journeys ?? {};
  return new JourneyRegistry().registerAll(defs);
}

function parseArgs(argv) {
  const options = { list: false, selfCheck: false, bail: false, ids: [], help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list') options.list = true;
    else if (arg === '--self-check') options.selfCheck = true;
    else if (arg === '--bail') options.bail = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--journey' || arg === '--id') {
      const value = argv[++i];
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`${arg} requires a journey id`);
      }
      options.ids.push(...value.split(',').map((id) => id.trim()).filter(Boolean));
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/drive-bot.mjs [options]

Options:
  --list                  List registered journeys from tests/l3/journeys.mjs
  --journey <id[,id]>     Run only the named journey(s)
  --bail                  Stop after the first failing journey
  --self-check            Prove the assertion engine without touching staging
  --help                  Show this help

With no registered journeys the script prints a notice and exits 0 (journeys
are added per phase).`);
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[drive-bot] ${err.message}`);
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

  const registry = await loadJourneys();
  const all = registry.list();
  if (!all.length) {
    console.warn(
      '[drive-bot] No L3 journeys registered yet (tests/l3/journeys.mjs absent or empty); ' +
        'journeys are added per phase.',
    );
    return;
  }
  if (options.list) {
    for (const journey of all) {
      console.log(`${journey.id} — ${journey.title} (${journey.steps.length} steps)`);
    }
    return;
  }

  let selected = all;
  if (options.ids.length) {
    const wanted = new Set(options.ids);
    const known = new Set(all.map((journey) => journey.id));
    const missing = options.ids.filter((id) => !known.has(id));
    if (missing.length) {
      console.error(`[drive-bot] Unknown journey id(s): ${missing.join(', ')}`);
      process.exit(2);
    }
    selected = all.filter((journey) => wanted.has(journey.id));
  }

  loadDotEnv();
  const transport = createStagingTransport();
  let failed = 0;
  for (const journey of selected) {
    const result = await runJourney(journey, transport, { bail: options.bail });
    const label = result.status === 'pass' ? 'PASS' : 'FAIL';
    console.log(`${label} ${result.id} — ${result.title} (${result.elapsedMs} ms)`);
    for (const failure of result.failures) console.log(`     ${failure}`);
    if (result.notRun) console.log(`     ${result.notRun} step(s) not run (bail)`);
    if (result.status === 'fail') {
      failed++;
      if (options.bail) break;
    }
  }
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error(`[drive-bot] Error: ${err?.stack ?? err}`);
  process.exit(1);
});
