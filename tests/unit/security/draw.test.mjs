// L1 unit suite for tgcloud/lib/security/draw.js (task 1.6; spec §9.2, §9.3;
// QA §3 draw row, §7.2). Pure Node: no SDK imports (T-BOUND).
//
// Covers: pure-JS SHA-256 known vectors + Node cross-check, UTF-8 encoder,
// secureSeed (128 bits from crypto.getRandomValues), commitHash fixture
// stability, deterministic PRNG, 31-bit rejection sampling with bounded cap,
// partial Fisher-Yates permutation/tail property, min(n,k) edge, replay
// determinism 3×, the 20-seed per-commit bias battery (chi-square p > 0.01)
// and the deep fairness battery (100k per commit; 1M with --nightly/RNG_NIGHTLY
// — chi-square p > 0.001 and every frequency within ±1.5% of k/n).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RAND31_MAX,
  RAND31_REJECTION_CAP,
  RAND31_SPACE,
  SEED_BYTES,
  SEED_HEX_LENGTH,
  commitHash,
  createRng,
  fisherYatesSample,
  rand31,
  randBelow,
  replay,
  secureSeed,
  sha256Hex,
  utf8Bytes,
} from '../../../tgcloud/lib/security/draw.js';

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
);
const NIGHTLY =
  process.env.RNG_NIGHTLY === '1' || process.argv.includes('--nightly');

const FIXTURE_SEED = '00112233445566778899aabbccddeeff';

function nodeSha256(input) {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

// Deterministic 128-bit seed stream (splitmix32 x4) for the fairness batteries.
function makeSeedStream(initial) {
  let state = initial >>> 0;
  return function nextSeedHex() {
    let out = '';
    for (let j = 0; j < 4; j += 1) {
      state = (state + 0x9e3779b9) >>> 0;
      let z = state;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
      z = (z ^ (z >>> 16)) >>> 0;
      out += z.toString(16).padStart(8, '0');
    }
    return out;
  };
}

// Regularized upper incomplete gamma Q(a, x) for exact chi-square p-values
// (pure JS test helper — no npm/stat library).
const LANCZOS_COEFFICIENTS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028,
  771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

function logGamma(x) {
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  }
  const z = x - 1;
  let a = LANCZOS_COEFFICIENTS[0];
  const t = z + 7.5;
  for (let i = 1; i < LANCZOS_COEFFICIENTS.length; i += 1) {
    a += LANCZOS_COEFFICIENTS[i] / (z + i);
  }
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

function gammaQ(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 10000; n += 1) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-14) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    return 1 - p;
  }
  let b = x + 1 - a;
  let c = 1 / 1e-300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 10000; i += 1) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

function chiSquarePValue(chi2, df) {
  return gammaQ(df / 2, chi2 / 2);
}

describe('draw constants and purity', () => {
  test('seed and 31-bit constants match spec §9.2', () => {
    assert.equal(SEED_BYTES, 16);
    assert.equal(SEED_HEX_LENGTH, 32);
    assert.equal(RAND31_SPACE, 2 ** 31);
    assert.equal(RAND31_MAX, 2 ** 31 - 1);
    assert.equal(RAND31_REJECTION_CAP, 64);
  });

  test('source stays pure: no imports, no sdk/npm, no Math.random, no timers', () => {
    const source = fs.readFileSync(
      path.join(REPO_ROOT, 'tgcloud/lib/security/draw.js'),
      'utf8',
    );
    const specifiers = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    assert.deepEqual(specifiers, []);
    assert.doesNotMatch(source, /\brequire\s*\(/);
    assert.doesNotMatch(source, /\bimport\s*\(/);
    assert.doesNotMatch(source, /\bMath\.random\b/);
    assert.doesNotMatch(source, /\bsetTimeout\b|\bsetInterval\b/);
  });
});

describe('pure-JS SHA-256 and UTF-8', () => {
  test('known SHA-256 vectors (entry check fixtures): empty, "abc", multi-block', () => {
    assert.equal(
      sha256Hex(''),
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    assert.equal(
      sha256Hex('abc'),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    assert.equal(
      sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  test('matches Node crypto across padding boundaries and byte inputs', () => {
    const lengths = [0, 1, 54, 55, 56, 63, 64, 65, 119, 120, 128, 300];
    for (const len of lengths) {
      const input = 'a'.repeat(len);
      assert.equal(sha256Hex(input), nodeSha256(input), `len=${len}`);
    }
    const unicode = 'Ünïcødé 🐦 𐍈 中文 — mixed';
    assert.equal(sha256Hex(unicode), nodeSha256(unicode));
    const bytes = Uint8Array.of(0, 1, 2, 127, 128, 254, 255);
    assert.equal(sha256Hex(bytes), nodeSha256(bytes));
    assert.equal(sha256Hex(new Uint8Array(0)), nodeSha256(''));
  });

  test('utf8Bytes matches Buffer UTF-8 and replaces lone surrogates', () => {
    const samples = [
      '',
      'ASCII text 123',
      'é',
      '中文',
      '😀',
      'a𠮷b',
      '\ud800', // lone high surrogate at end
      '\ud800A', // high surrogate followed by non-low
      '\udc00', // lone low surrogate
      '\ud83d\ude00', // valid pair
    ];
    for (const sample of samples) {
      assert.deepEqual(
        Array.from(utf8Bytes(sample)),
        Array.from(Buffer.from(sample, 'utf8')),
        JSON.stringify(sample),
      );
    }
    assert.throws(() => utf8Bytes(123), TypeError);
    assert.throws(() => utf8Bytes(null), TypeError);
  });

  test('sha256Hex rejects inputs that are not string or Uint8Array', () => {
    for (const bad of [null, undefined, 123, {}, [1, 2]]) {
      assert.throws(() => sha256Hex(bad), TypeError);
    }
  });
});

describe('commitHash', () => {
  test('commitment fixture stability: sha256(seed || giveawayId || n)', () => {
    const expected = '5793883cffb9bdc31b0195a12f3c533febc8f9472d8b9358b07051345ab5aa9f';
    assert.equal(commitHash(FIXTURE_SEED, 4242, 1000), expected);
    // same message as literal concatenation in Node crypto
    assert.equal(commitHash(FIXTURE_SEED, 4242, 1000), nodeSha256(`${FIXTURE_SEED}42421000`));
    // stable across repeats and string/number giveaway ids
    assert.equal(commitHash(FIXTURE_SEED, 4242, 1000), commitHash(FIXTURE_SEED, '4242', 1000));
    assert.equal(commitHash(FIXTURE_SEED, 4242, 1000), commitHash(FIXTURE_SEED, 4242, 1000));
    assert.match(commitHash(FIXTURE_SEED, 4242, 1000), /^[0-9a-f]{64}$/);
  });

  test('Uint8Array seed concatenates raw bytes; changing any component changes hash', () => {
    const seedBytes = Uint8Array.from({ length: 16 }, (_, i) => i);
    const expected = nodeSha256(
      Buffer.concat([Buffer.from(seedBytes), Buffer.from('42421000', 'utf8')]),
    );
    assert.equal(commitHash(seedBytes, 4242, 1000), expected);
    const base = commitHash(FIXTURE_SEED, 4242, 1000);
    assert.notEqual(commitHash(FIXTURE_SEED, 4243, 1000), base);
    assert.notEqual(commitHash(FIXTURE_SEED, 4242, 1001), base);
    assert.notEqual(
      commitHash('ffeeddccbbaa99887766554433221100', 4242, 1000),
      base,
    );
  });

  test('validates seed, giveawayId and n', () => {
    assert.throws(() => commitHash('', 1, 10), TypeError);
    assert.throws(() => commitHash(new Uint8Array(0), 1, 10), TypeError);
    assert.throws(() => commitHash(null, 1, 10), TypeError);
    assert.throws(() => commitHash(42, 1, 10), TypeError);
    assert.throws(() => commitHash(FIXTURE_SEED, '', 10), TypeError);
    assert.throws(() => commitHash(FIXTURE_SEED, 1.5, 10), TypeError);
    assert.throws(() => commitHash(FIXTURE_SEED, null, 10), TypeError);
    assert.throws(() => commitHash(FIXTURE_SEED, 1, -1), TypeError);
    assert.throws(() => commitHash(FIXTURE_SEED, 1, 1.5), TypeError);
    assert.throws(() => commitHash(FIXTURE_SEED, 1, '10'), TypeError);
  });
});

describe('secureSeed', () => {
  test('returns 128 bits (32 hex chars) from crypto.getRandomValues', () => {
    const seed = secureSeed();
    assert.match(seed, /^[0-9a-f]{32}$/);
    assert.equal(seed.length, SEED_HEX_LENGTH);
    assert.notEqual(secureSeed(), seed);
  });

  test('requests exactly 16 bytes and hex-encodes them', () => {
    let requestedLength = 0;
    const stub = {
      getRandomValues(bytes) {
        requestedLength = bytes.length;
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = i;
        return bytes;
      },
    };
    assert.equal(secureSeed(stub), '000102030405060708090a0b0c0d0e0f');
    assert.equal(requestedLength, 16);
  });

  test('throws when crypto.getRandomValues is unavailable', () => {
    assert.throws(() => secureSeed(null), /getRandomValues/);
    assert.throws(() => secureSeed(42), /getRandomValues/);
    assert.throws(() => secureSeed({}), /getRandomValues/);
    assert.throws(() => secureSeed({ getRandomValues: 'nope' }), /getRandomValues/);
  });
});

describe('PRNG core and mod-bias rejection sampling', () => {
  test('rand31 returns the top 31 bits of a uint32 source', () => {
    assert.equal(rand31(() => 0), 0);
    assert.equal(rand31(() => 0xffffffff), 0x7fffffff);
    assert.equal(rand31(() => 0x80000001), 0x40000000);
    assert.throws(() => rand31(null), TypeError);
    assert.throws(() => rand31(5), TypeError);
  });

  test('randBelow rejection sampling avoids mod bias and uses the rejection path', () => {
    assert.equal(randBelow(1, () => assert.fail('max=1 must not consume')), 0);
    // 2^31 is divisible by 2 -> no rejection for max=2.
    let calls = 0;
    assert.equal(
      randBelow(2, () => {
        calls += 1;
        return 0xffffffff;
      }),
      1,
    );
    assert.equal(calls, 1);

    // max=3: limit = 2147483646; 0xffffffff (x=2147483647) is rejected once.
    const sequence = [0xffffffff, 0x00000004]; // x=2147483647 rejected, x=2 accepted
    let index = 0;
    const result = randBelow(3, () => sequence[index++]);
    assert.equal(result, 2);
    assert.equal(index, 2);

    // max=3, cap=3, always-rejected source: bounded — falls back after 3 draws.
    let rejectionCalls = 0;
    const capped = randBelow(
      3,
      () => {
        rejectionCalls += 1;
        return 0xffffffff;
      },
      3,
    );
    assert.equal(capped, RAND31_MAX % 3);
    assert.equal(rejectionCalls, 3);

    // max = 2^31 is allowed (no rejection possible).
    assert.equal(randBelow(RAND31_SPACE, () => 0xffffffff), RAND31_MAX);
  });

  test('randBelow validates max, source and cap', () => {
    const source = () => 0;
    assert.throws(() => randBelow(0, source), RangeError);
    assert.throws(() => randBelow(-1, source), RangeError);
    assert.throws(() => randBelow(1.5, source), RangeError);
    assert.throws(() => randBelow(RAND31_SPACE + 1, source), RangeError);
    assert.throws(() => randBelow(10, null), TypeError);
    assert.throws(() => randBelow(10, source, 0), RangeError);
    assert.throws(() => randBelow(10, source, 1.5), RangeError);
  });

  test('createRng is deterministic with fixed-seed fixture and exposes methods', () => {
    const rng = createRng(FIXTURE_SEED);
    assert.equal(Object.isFrozen(rng), true);
    const first = [rng.nextUint32(), rng.nextUint32(), rng.nextUint32(), rng.nextUint32()];
    assert.deepEqual(first, [289699754, 3736878168, 1212253164, 2332601211]);

    const again = createRng(FIXTURE_SEED);
    assert.deepEqual(
      [again.nextUint32(), again.nextUint32(), again.nextUint32(), again.nextUint32()],
      first,
    );
    assert.notEqual(createRng('ffeeddccbbaa99887766554433221100').nextUint32(), first[0]);

    const a = createRng(FIXTURE_SEED);
    const b = createRng(FIXTURE_SEED);
    for (let i = 0; i < 10; i += 1) {
      const x = a.rand31();
      assert.equal(x, b.nextUint32() >>> 1);
      assert.ok(x >= 0 && x <= RAND31_MAX);
    }
    for (let i = 0; i < 10; i += 1) {
      const value = a.randBelow(17);
      assert.ok(Number.isInteger(value) && value >= 0 && value < 17);
      assert.equal(a.randBelow(1), 0);
    }
  });

  test('seeds accept 16-byte Uint8Array, hex (any case), other seed strings and hashed bytes', () => {
    const bytes = Uint8Array.from({ length: 16 }, (_, i) => i);
    const hex = '000102030405060708090a0b0c0d0e0f';
    assert.equal(createRng(bytes).nextUint32(), createRng(hex).nextUint32());
    assert.equal(createRng(hex.toUpperCase()).nextUint32(), createRng(hex).nextUint32());

    const shortSeed = Uint8Array.of(1, 2, 3, 4);
    assert.equal(createRng(shortSeed).nextUint32(), createRng(shortSeed).nextUint32());
    assert.equal(createRng('some-arbitrary-seed').nextUint32(), createRng('some-arbitrary-seed').nextUint32());
    assert.notEqual(createRng('some-arbitrary-seed').nextUint32(), createRng('other-seed').nextUint32());
  });

  test('createRng rejects invalid seeds', () => {
    for (const bad of ['', new Uint8Array(0), null, undefined, 42, {}]) {
      assert.throws(() => createRng(bad), TypeError);
    }
  });
});

describe('partial Fisher-Yates sample and replay', () => {
  const SEED = FIXTURE_SEED;
  const IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  test('validates ids, k and seed', () => {
    assert.throws(() => fisherYatesSample('not-array', 1, SEED), TypeError);
    assert.throws(() => fisherYatesSample(IDS, -1, SEED), RangeError);
    assert.throws(() => fisherYatesSample(IDS, 1.5, SEED), RangeError);
    assert.throws(() => fisherYatesSample(IDS, '2', SEED), RangeError);
    assert.throws(() => fisherYatesSample([1, null], 1, SEED), TypeError);
    assert.throws(() => fisherYatesSample([1, undefined], 1, SEED), TypeError);
    assert.throws(() => fisherYatesSample([1, 2, 1], 1, SEED), TypeError);
    assert.throws(() => fisherYatesSample(IDS, 1, ''), TypeError);
  });

  test('partial shuffle touches only the first k slots; stable fixture and permutation', () => {
    const input = IDS.slice();
    const result = fisherYatesSample(input, 3, SEED);
    assert.deepEqual(result, [8, 1, 9, 2, 3, 4, 5, 6, 7, 10]);
    assert.deepEqual(input, IDS, 'input must not be mutated');
    const winners = result.slice(0, 3);
    assert.deepEqual(winners, [8, 1, 9]);
    assert.deepEqual(result.slice(3), [2, 3, 4, 5, 6, 7, 10]);
    assert.deepEqual(
      result.slice(3),
      IDS.filter((id) => !winners.includes(id)),
      'remaining n-k keep original relative order',
    );
    assert.deepEqual([...result].sort((a, b) => a - b), IDS);
    assert.equal(new Set(result).size, IDS.length);
  });

  test('permutation/tail property holds across generated seeds and sizes', () => {
    const nextSeed = makeSeedStream(0x51ed270b);
    for (let trial = 0; trial < 30; trial += 1) {
      const n = 2 + (trial % 23);
      const k = 1 + (trial % n);
      const ids = Array.from({ length: n }, (_, i) => 1000 + i);
      const seed = nextSeed();
      const result = fisherYatesSample(ids, k, seed);
      const winners = result.slice(0, k);
      assert.equal(result.length, n);
      assert.equal(new Set(result).size, n);
      assert.deepEqual([...result].sort((a, b) => a - b), [...ids].sort((a, b) => a - b));
      assert.deepEqual(result.slice(k), ids.filter((id) => !winners.includes(id)));
    }
  });

  test('min(n,k) edge: k=0 copy, empty ids, and k >= n -> all win ranked by shuffle order', () => {
    const copy = fisherYatesSample(IDS, 0, SEED);
    assert.deepEqual(copy, IDS);
    assert.notEqual(copy, IDS);
    assert.deepEqual(fisherYatesSample([], 0, SEED), []);
    assert.deepEqual(fisherYatesSample([], 5, SEED), []);

    const ordered = [1, 2, 3, 4, 5];
    const allWin = fisherYatesSample(ordered, 5, SEED);
    assert.deepEqual(allWin, [3, 2, 1, 5, 4]);
    assert.equal(allWin.length, 5);
    assert.deepEqual(fisherYatesSample(ordered, 99, SEED), allWin);
    assert.deepEqual(fisherYatesSample(ordered, 5, SEED), allWin);
  });

  test('replay is deterministic: same seed + same ordered ids -> identical winners 3x', () => {
    const winners = [8, 1, 9];
    for (let run = 0; run < 3; run += 1) {
      const replayed = replay(SEED, IDS, 3);
      assert.deepEqual(replayed, fisherYatesSample(IDS, 3, SEED));
      assert.deepEqual(replayed.slice(0, 3), winners);
    }
    const nextSeed = makeSeedStream(0x0ddba11);
    for (let trial = 0; trial < 100; trial += 1) {
      const seed = nextSeed();
      const n = 5 + (trial % 40);
      const k = 1 + (trial % n);
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      const first = replay(seed, ids, k);
      assert.deepEqual(replay(seed, ids, k), first);
      assert.deepEqual(replay(seed, ids, k), first);
      assert.deepEqual(first, fisherYatesSample(ids, k, seed));
    }
  });
});

describe('draw fairness batteries (QA §3 / §7.2)', () => {
  test('chi-square p-value helper matches known critical values', () => {
    assert.ok(Math.abs(chiSquarePValue(3.841459, 1) - 0.05) < 1e-5);
    assert.ok(Math.abs(chiSquarePValue(18.307038, 10) - 0.05) < 1e-4);
    assert.equal(chiSquarePValue(0, 10), 1);
  });

  test('RNG per-commit bias battery: 20 seeds x n=1000, k=50 chi-square p > 0.01', () => {
    const nextSeed = makeSeedStream(0x12345678);
    const n = 1000;
    const k = 50;
    const ids = Array.from({ length: n }, (_, i) => i + 1);
    const counts = new Uint32Array(n);
    let totalWinners = 0;
    for (let s = 0; s < 20; s += 1) {
      const order = fisherYatesSample(ids, k, nextSeed());
      for (let i = 0; i < k; i += 1) {
        counts[order[i] - 1] += 1;
        totalWinners += 1;
      }
    }
    assert.equal(totalWinners, 20 * k);
    const expected = (20 * k) / n;
    let chi2 = 0;
    for (let i = 0; i < n; i += 1) {
      chi2 += ((counts[i] - expected) ** 2) / expected;
    }
    const p = chiSquarePValue(chi2, n - 1);
    assert.ok(p > 0.01, `per-commit chi-square p=${p} (chi2=${chi2}, df=${n - 1})`);
  });

  test(
    NIGHTLY
      ? 'RNG nightly deep battery: 1M draws, n=100, k=10 (p > 0.001, freq within ±1.5%)'
      : 'RNG deep battery (per-commit 100k; --nightly runs 1M): n=100, k=10 (p > 0.001, freq within ±1.5%)',
    () => {
      const draws = NIGHTLY ? 1_000_000 : 100_000;
      const nextSeed = makeSeedStream(0xabcdef01);
      const n = 100;
      const k = 10;
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      const counts = new Uint32Array(n);
      for (let d = 0; d < draws; d += 1) {
        const order = fisherYatesSample(ids, k, nextSeed());
        for (let i = 0; i < k; i += 1) {
          counts[order[i] - 1] += 1;
        }
      }
      const ratio = k / n;
      // Full 1M battery: strict reading of QA §7.2 — each participant's
      // selection frequency within ±1.5% of k/n (0.015 * k/n). The 100k
      // per-commit subset uses the corresponding 5-sigma multinomial bound so
      // it stays statistically meaningful without flaking.
      const tolerance = NIGHTLY
        ? 0.015 * ratio
        : 5 * Math.sqrt((ratio * (1 - ratio)) / draws);
      let totalWinners = 0;
      let chi2 = 0;
      let maxDeviation = 0;
      for (let i = 0; i < n; i += 1) {
        totalWinners += counts[i];
        const frequency = counts[i] / draws;
        const deviation = Math.abs(frequency - ratio);
        if (deviation > maxDeviation) maxDeviation = deviation;
        const expected = draws * ratio;
        chi2 += ((counts[i] - expected) ** 2) / expected;
        assert.ok(
          deviation <= tolerance,
          `participant ${i + 1} frequency ${frequency} deviates ${deviation} from ${ratio} (tolerance ${tolerance})`,
        );
      }
      assert.equal(totalWinners, draws * k);
      const p = chiSquarePValue(chi2, n - 1);
      assert.ok(p > 0.001, `deep chi-square p=${p} (chi2=${chi2}, df=${n - 1})`);
      assert.ok(maxDeviation <= tolerance);
    },
  );
});
