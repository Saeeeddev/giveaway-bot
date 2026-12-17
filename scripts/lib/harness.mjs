// Shared helpers for the local test toolchain (scripts/ only — never deployed).
// Used by tgr.mjs, drive-bot.mjs, loadgen.mjs and migrate-dryrun.mjs.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSON5 from 'json5';

export const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);

const ANSI_RE = /\u001b\[[0-9;]*m/g;

export function stripAnsi(text) {
  return String(text ?? '').replace(ANSI_RE, '');
}

/**
 * Load KEY=VALUE pairs from the repo's .env into process.env without
 * overwriting values already supplied by the caller (CI sets TGCLOUD_TOKEN).
 * Never prints or logs values.
 */
export function loadDotEnv(file = path.join(REPO_ROOT, '.env')) {
  if (!fs.existsSync(file)) return 0;
  let loaded = 0;
  const text = fs.readFileSync(file, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue;
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
    loaded++;
  }
  return loaded;
}

/**
 * Run `npx tgcloud <args...>` locally. Captures stdout/stderr and elapsed ms.
 * Never rejects for a non-zero exit; callers inspect exitCode/ok.
 */
export function runTgcloud(args, options = {}) {
  const {
    timeoutMs = 120_000,
    cwd = REPO_ROOT,
    env = process.env,
  } = options;
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const fullArgs = ['tgcloud', ...args];
  const startedAt = Date.now();

  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, fullArgs, {
        cwd,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({
        ok: false,
        exitCode: 1,
        signal: null,
        stdout: '',
        stderr: String(err?.message ?? err),
        elapsedMs: Date.now() - startedAt,
        timedOut: false,
        spawnError: true,
      });
      return;
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // The child may already have exited between the timer and kill().
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: 1,
        signal: null,
        stdout,
        stderr: `${stderr}${String(err?.message ?? err)}`,
        elapsedMs: Date.now() - startedAt,
        timedOut,
        spawnError: true,
      });
    });
    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: !timedOut && code === 0,
        exitCode: code ?? (timedOut ? 124 : 1),
        signal: signal ?? null,
        stdout,
        stderr,
        elapsedMs: Date.now() - startedAt,
        timedOut,
        spawnError: false,
      });
    });
  });
}

/**
 * Parse the return value out of `npx tgcloud run` output.
 * The CLI prints logs and then the return line `< <JSON5 value>  <N>ms`
 * (with ANSI, from @tgcloud/cli formatRunReturn). Values use JSON5, not strict
 * JSON (`{a:1}` / `'text'`), so parse with JSON5. Also returns the CLI-printed
 * elapsed time in ms when present.
 */
export function parseRunOutput(stdout) {
  const clean = stripAnsi(stdout);
  const lines = clean.split(/\r?\n/);

  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith('< ')) {
      start = i;
      break;
    }
  }

  let raw;
  let cliElapsedMs = null;
  if (start >= 0) {
    raw = lines.slice(start).join('\n').slice(2);
    const timeMatch = /\s+(\d+(?:\.\d+)?)ms\s*$/.exec(raw);
    if (timeMatch) {
      cliElapsedMs = Number(timeMatch[1]);
      raw = raw.slice(0, timeMatch.index);
    }
    raw = raw.trim();
  } else {
    raw = clean.trim();
    if (!raw) {
      return {
        ok: false,
        result: undefined,
        raw: '',
        parseError: 'empty output',
        cliElapsedMs: null,
      };
    }
  }

  if (raw === 'undefined') {
    return { ok: true, result: undefined, raw, parseError: null, cliElapsedMs };
  }
  try {
    return { ok: true, result: JSON5.parse(raw), raw, parseError: null, cliElapsedMs };
  } catch (err) {
    if (start >= 0) {
      // The CLI prints string returns unquoted (formatValue returns strings
      // verbatim), while every other value goes through JSON5.stringify. So
      // non-JSON5 text on the return line is the string value itself.
      return {
        ok: true,
        result: raw,
        raw,
        parseError: null,
        cliElapsedMs,
        plainString: true,
      };
    }
    return {
      ok: false,
      result: undefined,
      raw,
      parseError: err.message,
      cliElapsedMs,
    };
  }
}

/** Resolve a dot/bracket path (e.g. `result.blocks[0].text`) against an object. */
export function resolvePath(root, dottedPath) {
  if (dottedPath === undefined || dottedPath === null || dottedPath === '') return root;
  const tokens = String(dottedPath).match(/[^.[\]]+/g) ?? [];
  let current = root;
  for (const token of tokens) {
    if (current === null || current === undefined) return undefined;
    current = current[token];
  }
  return current;
}

export function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)) {
    return true;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      deepEqual(a[key], b[key]),
  );
}

function stringifyTarget(value) {
  if (typeof value === 'string') return value;
  if (value === undefined) return 'undefined';
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function expectedValueOf(block) {
  if (Object.prototype.hasOwnProperty.call(block, 'expected')) return block.expected;
  if (Object.prototype.hasOwnProperty.call(block, 'equals')) return block.equals;
  if (Object.prototype.hasOwnProperty.call(block, 'value')) return block.value;
  return undefined;
}

function targetOf(block, context) {
  if (Object.prototype.hasOwnProperty.call(block, 'actual')) return block.actual;
  if (block.path !== undefined) return resolvePath(context, block.path);
  if (Object.prototype.hasOwnProperty.call(context, 'result')) return context.result;
  return context;
}

function describeValue(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  if (value === undefined) return 'undefined';
  try {
    const text = JSON.stringify(value);
    return text.length > 240 ? `${text.slice(0, 237)}...` : text;
  } catch {
    return String(value);
  }
}

/**
 * Declarative assertion block:
 *   { op: 'equals'|'notEquals', path?, actual?, expected }
 *   { op: 'contains'|'notContains', path?, actual?, value: string | string[] }
 *   { op: 'truthy'|'falsy', path?, actual? }
 *   { op: 'exists', path?, nonEmpty? }
 *   { op: 'length', path?, actual?, expected: number }
 *   { op: 'match', path?, actual?, pattern, flags? }
 *   { op: 'marker', path: '<repo-relative file>', contains?: string | string[] }
 */
export function evaluateAssertions(assertions, context = {}, options = {}) {
  const rootDir = options.rootDir ?? REPO_ROOT;
  const list = Array.isArray(assertions)
    ? assertions
    : assertions === undefined || assertions === null
      ? []
      : [assertions];

  const failures = [];
  let passed = 0;

  list.forEach((block, index) => {
    const where = `assertion #${index + 1}`;
    if (!block || typeof block !== 'object' || Array.isArray(block)) {
      failures.push(`${where}: assertion must be an object`);
      return;
    }
    const op = block.op ?? 'equals';
    const pathLabel = block.path !== undefined ? ` at "${block.path}"` : '';
    const fail = (message) => {
      failures.push(`${where} (${op}${pathLabel}): ${message}`);
    };

    try {
      if (op === 'marker') {
        if (typeof block.path !== 'string' || !block.path) {
          fail('marker assertion requires a path');
          return;
        }
        const abs = path.resolve(rootDir, block.path);
        if (!fs.existsSync(abs)) {
          fail(`marker file not found: ${block.path}`);
          return;
        }
        const content = fs.readFileSync(abs, 'utf8');
        const needles = Array.isArray(block.contains)
          ? block.contains
          : block.contains === undefined
            ? []
            : [block.contains];
        const missing = needles.filter((needle) => !content.includes(String(needle)));
        if (missing.length) {
          fail(
            `marker file ${block.path} is missing ${missing
              .map((item) => JSON.stringify(String(item)))
              .join(', ')}`,
          );
          return;
        }
        passed++;
        return;
      }

      const target = targetOf(block, context);
      switch (op) {
        case 'equals':
        case 'eq': {
          const expected = expectedValueOf(block);
          if (!deepEqual(target, expected)) {
            fail(`expected ${describeValue(expected)}, got ${describeValue(target)}`);
            return;
          }
          break;
        }
        case 'notEquals':
        case 'notEq': {
          const expected = expectedValueOf(block);
          if (deepEqual(target, expected)) {
            fail(`expected value different from ${describeValue(expected)}`);
            return;
          }
          break;
        }
        case 'contains':
        case 'notContains': {
          if (block.value === undefined) {
            fail('contains assertion requires a value');
            return;
          }
          const haystack = stringifyTarget(target);
          const needles = Array.isArray(block.value) ? block.value : [block.value];
          const found = needles.filter((needle) => haystack.includes(String(needle)));
          if (op === 'contains' && found.length !== needles.length) {
            const missing = needles.filter((needle) => !haystack.includes(String(needle)));
            fail(`missing ${missing.map((item) => JSON.stringify(String(item))).join(', ')}`);
            return;
          }
          if (op === 'notContains' && found.length) {
            fail(`unexpected ${found.map((item) => JSON.stringify(String(item))).join(', ')}`);
            return;
          }
          break;
        }
        case 'truthy': {
          if (!target) {
            fail(`expected truthy, got ${describeValue(target)}`);
            return;
          }
          break;
        }
        case 'falsy': {
          if (target) {
            fail(`expected falsy, got ${describeValue(target)}`);
            return;
          }
          break;
        }
        case 'exists': {
          if (target === undefined || target === null) {
            fail('expected a value, got none');
            return;
          }
          if (block.nonEmpty) {
            const empty =
              (typeof target === 'string' || Array.isArray(target)) && target.length === 0;
            const objectEmpty =
              target && typeof target === 'object' &&
              !Array.isArray(target) && Object.keys(target).length === 0;
            if (empty || objectEmpty) {
              fail(`expected a non-empty value, got ${describeValue(target)}`);
              return;
            }
          }
          break;
        }
        case 'length': {
          const expected = expectedValueOf(block);
          const actualLength = target?.length;
          if (actualLength !== expected) {
            fail(`expected length ${describeValue(expected)}, got ${describeValue(actualLength)}`);
            return;
          }
          break;
        }
        case 'match': {
          const pattern = block.pattern ?? block.value;
          if (pattern === undefined) {
            fail('match assertion requires a pattern');
            return;
          }
          const regex = new RegExp(String(pattern), block.flags ?? '');
          if (!regex.test(stringifyTarget(target))) {
            fail(`value does not match /${pattern}/${block.flags ?? ''}`);
            return;
          }
          break;
        }
        default:
          fail(`unknown assertion op "${op}"`);
          return;
      }
      passed++;
    } catch (err) {
      fail(`evaluation threw: ${err?.message ?? err}`);
    }
  });

  return { ok: failures.length === 0, passed, failures };
}

export function makeRunId(prefix = 'run') {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 17);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${stamp}-${suffix}`;
}
