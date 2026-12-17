#!/usr/bin/env node
// Staging synthetic-population generator scaffold (QA §2.3, §8.1).
//
// QA contract: synthetic users live in a distinct Telegram-id range starting at
// 9_000_000_000 + seed, and seeding runs through the `tasks/seed` platform task
// in chunked batched inserts (below the SQLite variable cap).
//
// Task 0.2 ships the id-range logic, matrix/chunk planning and a --self-check
// mode that validates everything without touching the database. The actual
// `tgcloud/tasks/seed.js` task and full 100k population land in task 10.1.
//
// Usage:
//   node scripts/seed.mjs --self-check [--seed N] [--count N]
//   node scripts/seed.mjs [--seed N] [--count N]     (requires tasks/seed)

import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, loadDotEnv, parseRunOutput, runTgcloud } from './lib/harness.mjs';

export const SYNTHETIC_ID_BASE = 9_000_000_000;
export const DEFAULT_SEED = 1;
export const DEFAULT_USER_COUNT = 100_000;
export const SEED_TASK_MODULE = 'tasks/seed';
export const SEED_TASK_FILE = path.join(REPO_ROOT, 'tgcloud', 'tasks', 'seed.js');

// QA §8.1 population distribution.
export const USER_DISTRIBUTION = {
  langs: { fa: 0.45, en: 0.35, ru: 0.2 },
  premiumRate: 0.1,
  referralRate: 0.15,
};

// QA §2.3 seeded giveaway matrix axes (6×2×2×2×2×4×3 = 1,152 rows).
export const MATRIX_AXES = {
  status: ['draft', 'scheduled', 'running', 'verifying', 'finished', 'cancelled'],
  endCondition: ['by_time', 'by_count'],
  captcha: [false, true],
  dailyToken: [false, true],
  friendsOnly: [false, true],
  winnerCount: [1, 2, 10, 1000],
  requiredChannels: [0, 1, 10],
};
export const MATRIX_ROW_COUNT = 1152;

// Conservative cap below SQLite's historic 999-variable limit (spec L6).
export const SQLITE_MAX_VARIABLES = 900;

/** First synthetic Telegram id for a seed. */
export function syntheticUserId(seed, index = 0) {
  return SYNTHETIC_ID_BASE + seed + index;
}

export function syntheticIdRange(seed, count) {
  if (!Number.isInteger(seed) || seed < 0) {
    throw new Error(`seed must be a non-negative integer (got ${seed})`);
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`count must be a non-negative integer (got ${count})`);
  }
  const start = syntheticUserId(seed, 0);
  const end = count === 0 ? start : syntheticUserId(seed, count - 1);
  if (!Number.isSafeInteger(end)) {
    throw new Error(`id range exceeds Number.MAX_SAFE_INTEGER (seed=${seed}, count=${count})`);
  }
  return { start, end };
}

/** Expand the full seeded giveaway matrix (QA §2.3). */
export function buildGiveawayMatrix() {
  const rows = [];
  for (const status of MATRIX_AXES.status) {
    for (const endCondition of MATRIX_AXES.endCondition) {
      for (const captchaOn of MATRIX_AXES.captcha) {
        for (const dailyTokenOn of MATRIX_AXES.dailyToken) {
          for (const friendsOnlyOn of MATRIX_AXES.friendsOnly) {
            for (const winnerCount of MATRIX_AXES.winnerCount) {
              for (const requiredChannelCount of MATRIX_AXES.requiredChannels) {
                rows.push({
                  status,
                  endCondition,
                  captchaOn,
                  dailyTokenOn,
                  friendsOnlyOn,
                  winnerCount,
                  requiredChannelCount,
                });
              }
            }
          }
        }
      }
    }
  }
  return rows;
}

/**
 * Split rows into chunks whose bound-variable count stays under the SQLite cap.
 * `columnsPerRow` is the number of columns in one INSERT row.
 */
export function chunkRows(rows, columnsPerRow, maxVariables = SQLITE_MAX_VARIABLES) {
  if (!Number.isInteger(columnsPerRow) || columnsPerRow <= 0) {
    throw new Error(`columnsPerRow must be a positive integer (got ${columnsPerRow})`);
  }
  const rowsPerChunk = Math.max(1, Math.floor(maxVariables / columnsPerRow));
  const chunks = [];
  for (let i = 0; i < rows.length; i += rowsPerChunk) {
    chunks.push(rows.slice(i, i + rowsPerChunk));
  }
  return chunks;
}

/** Plan chunk boundaries for `count` generated user rows without materialising them. */
export function planChunks(count, columnsPerRow, maxVariables = SQLITE_MAX_VARIABLES) {
  if (!Number.isInteger(columnsPerRow) || columnsPerRow <= 0) {
    throw new Error(`columnsPerRow must be a positive integer (got ${columnsPerRow})`);
  }
  const rowsPerChunk = Math.max(1, Math.floor(maxVariables / columnsPerRow));
  const chunks = [];
  for (let start = 0; start < count; start += rowsPerChunk) {
    chunks.push({ start, end: Math.min(count, start + rowsPerChunk) });
  }
  return chunks;
}

export function buildSeedPayload({ seed, count }) {
  const idRange = syntheticIdRange(seed, count);
  return {
    seed,
    count,
    idRange,
    distribution: USER_DISTRIBUTION,
    giveawayMatrix: {
      enabled: true,
      rowCount: MATRIX_ROW_COUNT,
      axes: MATRIX_AXES,
    },
    chunking: {
      maxVariables: SQLITE_MAX_VARIABLES,
    },
  };
}

function selfCheck(seed, count) {
  const failures = [];
  const check = (condition, message) => {
    if (!condition) failures.push(message);
  };

  check(Number.isInteger(seed) && seed >= 0, `seed must be a non-negative integer (got ${seed})`);
  check(Number.isInteger(count) && count >= 0, `count must be a non-negative integer (got ${count})`);

  let range = null;
  if (!failures.length) {
    range = syntheticIdRange(seed, count);
    check(
      range.start >= SYNTHETIC_ID_BASE && Number.isSafeInteger(range.start),
      `range start ${range.start} must be >= ${SYNTHETIC_ID_BASE}`,
    );
    if (count > 0) {
      check(range.end >= range.start, 'range end must not precede start');
      const samples = new Set([
        syntheticUserId(seed, 0),
        syntheticUserId(seed, Math.min(count - 1, 1)),
        syntheticUserId(seed, count - 1),
      ]);
      const expectedSamples = count === 1 ? 1 : count === 2 ? 2 : 3;
      check(samples.size === expectedSamples, 'synthetic ids must be distinct');
    }
  }

  const matrix = buildGiveawayMatrix();
  check(
    matrix.length === MATRIX_ROW_COUNT,
    `giveaway matrix must have ${MATRIX_ROW_COUNT} rows, got ${matrix.length}`,
  );
  const matrixKeys = new Set(matrix.map((row) => JSON.stringify(row)));
  check(matrixKeys.size === matrix.length, 'giveaway matrix rows must be unique');

  if (!failures.length) {
    const columns = Object.keys(matrix[0]).length;
    const chunks = chunkRows(matrix, columns);
    const flattened = chunks.flat();
    check(flattened.length === matrix.length, 'matrix chunks must cover every row');
    check(
      chunks.every((chunk) => chunk.length * columns <= SQLITE_MAX_VARIABLES),
      `matrix chunk exceeds ${SQLITE_MAX_VARIABLES} SQLite variables`,
    );

    const userChunks = planChunks(count, 8);
    const covered = userChunks.reduce((sum, chunk) => sum + (chunk.end - chunk.start), 0);
    check(covered === count, `user chunk plan covers ${covered} of ${count} rows`);
    check(
      userChunks.every((chunk) => (chunk.end - chunk.start) * 8 <= SQLITE_MAX_VARIABLES),
      `user chunk exceeds ${SQLITE_MAX_VARIABLES} SQLite variables`,
    );

    const distributionTotal = Object.values(USER_DISTRIBUTION.langs).reduce((a, b) => a + b, 0);
    check(Math.abs(distributionTotal - 1) < 1e-9, 'language distribution must sum to 1');
  }

  if (failures.length) {
    console.error('[seed] self-check FAILED:');
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exitCode = 1;
    return;
  }

  const matrixColumns = 7;
  console.log(
    `[seed] self-check passed: seed=${seed}, count=${count}, ` +
      `idRange=${range.start}..${range.end}, matrix=${matrix.length} rows ` +
      `(${chunkRows(matrix, matrixColumns).length} chunks), ` +
      `userChunks=${planChunks(count, 8).length}`,
  );
}

function parseArgs(argv) {
  const options = {
    seed: DEFAULT_SEED,
    count: DEFAULT_USER_COUNT,
    selfCheck: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--self-check') {
      options.selfCheck = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--seed' || arg === '--count') {
      const raw = argv[++i];
      if (raw === undefined) throw new Error(`${arg} requires an integer value`);
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`${arg} must be a non-negative integer (got "${raw}")`);
      }
      if (arg === '--seed') options.seed = value;
      else options.count = value;
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/seed.mjs [options]

Options:
  --seed <n>      Synthetic id base offset: ids start at 9_000_000_000 + seed (default ${DEFAULT_SEED})
  --count <n>     Number of synthetic users to plan (default ${DEFAULT_USER_COUNT})
  --self-check    Validate parameters, id range, matrix and chunking without DB access
  --help          Show this help

Without --self-check, seeding delegates to \`tgcloud run tasks/seed\` once the
seeding task exists (task 10.1).`);
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[seed] ${err.message}`);
    process.exit(2);
  }
  if (options.help) {
    printHelp();
    return;
  }
  if (options.selfCheck) {
    selfCheck(options.seed, options.count);
    return;
  }

  if (!fs.existsSync(SEED_TASK_FILE)) {
    console.warn(
      `[seed] ${SEED_TASK_MODULE} is not present yet (the seeding task lands in task 10.1); ` +
        'nothing was sent. Use --self-check to validate parameters.',
    );
    return;
  }

  const payload = buildSeedPayload({ seed: options.seed, count: options.count });
  loadDotEnv();
  const proc = await runTgcloud(['run', SEED_TASK_MODULE, JSON.stringify(payload)], {
    timeoutMs: 300_000,
  });
  if (proc.stdout) process.stdout.write(proc.stdout);
  if (proc.stderr) process.stderr.write(proc.stderr);
  if (!proc.ok) {
    console.error(`[seed] tgcloud run ${SEED_TASK_MODULE} failed (exit ${proc.exitCode})`);
    process.exit(proc.exitCode || 1);
  }
  const parsed = parseRunOutput(proc.stdout);
  if (parsed.ok) {
    console.log(`[seed] seeded (${proc.elapsedMs} ms)`);
  }
}

main().catch((err) => {
  console.error(`[seed] Error: ${err?.stack ?? err}`);
  process.exit(1);
});
