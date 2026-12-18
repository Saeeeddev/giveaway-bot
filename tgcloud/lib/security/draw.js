// tgcloud/lib/security/draw.js — commit-then-reveal RNG core (task 1.6;
// spec §9.2, §9.3; QA §3 draw row, §7.2).
//
// Pure JS (L7): no sdk imports, no npm packages, no filesystem/network.
// `secureSeed()` reads 128 bits from the V8 Web Crypto global
// `crypto.getRandomValues`; everything else (SHA-256, PRNG, unbiased index
// sampling, partial Fisher-Yates, replay) is implemented here so the draw is
// deterministic and auditable from (seed, ordered ids, k).

/** 128-bit seed length in bytes (spec §9.2 step 6). */
export const SEED_BYTES = 16;

/** Hex-encoded seed length in characters (32 lower-case hex digits). */
export const SEED_HEX_LENGTH = SEED_BYTES * 2;

/** Number of values in a 31-bit unbiased draw: [0, 2^31). */
export const RAND31_SPACE = 0x80000000;

/** Largest value returned by rand31(): 2^31 - 1. */
export const RAND31_MAX = RAND31_SPACE - 1;

/**
 * Maximum consecutive rejected draws for an unbiased bounded index. The
 * rejection probability is < 0.5 for valid ranges; after this cap we fall back
 * to `x % max` so a broken/adversarial source can never loop forever.
 */
export const RAND31_REJECTION_CAP = 64;

const HEX_DIGITS = '0123456789abcdef';

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const SHA256_IV = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

/**
 * UTF-8 encode a JS string without TextEncoder/Buffer (pure V8-compatible).
 * Lone surrogates become U+FFFD, matching TextEncoder.
 *
 * @param {string} input
 * @returns {Uint8Array}
 */
export function utf8Bytes(input) {
  if (typeof input !== 'string') {
    throw new TypeError('utf8Bytes expects a string');
  }
  const out = [];
  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      } else {
        code = 0xfffd;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      code = 0xfffd;
    }
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      out.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return Uint8Array.from(out);
}

function asBytes(input) {
  if (typeof input === 'string') return utf8Bytes(input);
  if (input instanceof Uint8Array) return input;
  throw new TypeError('sha256Hex expects a string or Uint8Array');
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += HEX_DIGITS[bytes[i] >>> 4] + HEX_DIGITS[bytes[i] & 0x0f];
  }
  return out;
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function rotr(value, shift) {
  return ((value >>> shift) | (value << (32 - shift))) >>> 0;
}

function sha256Bytes(input) {
  const bytes = asBytes(input);
  const bitLength = bytes.length * 8;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const high = Math.floor(bitLength / 0x100000000) >>> 0;
  const low = bitLength >>> 0;
  const lenPos = paddedLength - 8;
  padded[lenPos] = (high >>> 24) & 0xff;
  padded[lenPos + 1] = (high >>> 16) & 0xff;
  padded[lenPos + 2] = (high >>> 8) & 0xff;
  padded[lenPos + 3] = high & 0xff;
  padded[lenPos + 4] = (low >>> 24) & 0xff;
  padded[lenPos + 5] = (low >>> 16) & 0xff;
  padded[lenPos + 6] = (low >>> 8) & 0xff;
  padded[lenPos + 7] = low & 0xff;

  const hash = SHA256_IV.slice();
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const p = offset + i * 4;
      w[i] = (
        (padded[p] << 24) |
        (padded[p + 1] << 16) |
        (padded[p + 2] << 8) |
        padded[p + 3]
      ) >>> 0;
    }
    for (let i = 16; i < 64; i += 1) {
      const x = w[i - 15];
      const y = w[i - 2];
      const s0 = (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) >>> 0;
      const s1 = (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = hash[0];
    let b = hash[1];
    let c = hash[2];
    let d = hash[3];
    let e = hash[4];
    let f = hash[5];
    let g = hash[6];
    let h = hash[7];
    for (let i = 0; i < 64; i += 1) {
      const s1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (s0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    hash[0] = (hash[0] + a) >>> 0;
    hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0;
    hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0;
    hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0;
    hash[7] = (hash[7] + h) >>> 0;
  }

  const digest = new Uint8Array(32);
  for (let i = 0; i < 8; i += 1) {
    const v = hash[i];
    digest[i * 4] = (v >>> 24) & 0xff;
    digest[i * 4 + 1] = (v >>> 16) & 0xff;
    digest[i * 4 + 2] = (v >>> 8) & 0xff;
    digest[i * 4 + 3] = v & 0xff;
  }
  return digest;
}

/**
 * SHA-256 hex digest of a UTF-8 string or raw bytes (pure JS, L7).
 *
 * @param {string | Uint8Array} input
 * @returns {string} 64 lower-case hex characters
 */
export function sha256Hex(input) {
  return bytesToHex(sha256Bytes(input));
}

function concatBytes(...parts) {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function seedBytesForHash(seed) {
  if (typeof seed === 'string') {
    if (seed.length === 0) {
      throw new TypeError('seed must be a non-empty string or Uint8Array');
    }
    return utf8Bytes(seed);
  }
  if (seed instanceof Uint8Array) {
    if (seed.length === 0) {
      throw new TypeError('seed must be a non-empty string or Uint8Array');
    }
    return seed;
  }
  throw new TypeError('seed must be a non-empty string or Uint8Array');
}

function idToText(value, name) {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new TypeError(`${name} must be a finite integer`);
    }
    return String(value);
  }
  if (typeof value === 'string') {
    if (value.length === 0) {
      throw new TypeError(`${name} must be a non-empty string`);
    }
    return value;
  }
  throw new TypeError(`${name} must be a non-empty string or integer`);
}

function countToText(n) {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new TypeError('n must be a non-negative integer');
  }
  return String(n);
}

/**
 * Commitment hash: sha256(seed || giveawayId || n), computed BEFORE reveal
 * (spec §9.2 step 7). The message bytes are the seed bytes (UTF-8 of a string
 * seed, or raw bytes for a Uint8Array seed) followed by the decimal giveawayId
 * and decimal participant count, with no separators.
 *
 * @param {string | Uint8Array} seed non-empty seed (secureSeed() returns a
 *   32-char hex string)
 * @param {number | string} giveawayId
 * @param {number} n participant count
 * @returns {string} 64-char sha256 hex digest
 */
export function commitHash(seed, giveawayId, n) {
  const seedBytes = seedBytesForHash(seed);
  const gidBytes = utf8Bytes(idToText(giveawayId, 'giveawayId'));
  const nBytes = utf8Bytes(countToText(n));
  return sha256Hex(concatBytes(seedBytes, gidBytes, nBytes));
}

/**
 * Read 128 fresh random bits from Web Crypto `crypto.getRandomValues` only
 * (no non-cryptographic fallback). Returns a 32-char lower-case hex string.
 *
 * @param {{ getRandomValues: (array: Uint8Array) => Uint8Array }} [cryptoImpl]
 * @returns {string}
 */
export function secureSeed(cryptoImpl = globalThis.crypto) {
  if (
    cryptoImpl === null ||
    typeof cryptoImpl !== 'object' ||
    typeof cryptoImpl.getRandomValues !== 'function'
  ) {
    throw new Error('secureSeed requires crypto.getRandomValues');
  }
  const bytes = new Uint8Array(SEED_BYTES);
  cryptoImpl.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function seedStateWords(seed) {
  let material;
  if (seed instanceof Uint8Array) {
    if (seed.length === 0) {
      throw new TypeError('seed must be a non-empty string or Uint8Array');
    }
    material = seed.length === SEED_BYTES
      ? seed
      : sha256Bytes(seed).slice(0, SEED_BYTES);
  } else if (typeof seed === 'string') {
    if (seed.length === 0) {
      throw new TypeError('seed must be a non-empty string or Uint8Array');
    }
    material = /^[0-9a-fA-F]{32}$/.test(seed)
      ? hexToBytes(seed)
      : sha256Bytes(seed).slice(0, SEED_BYTES);
  } else {
    throw new TypeError('seed must be a non-empty string or Uint8Array');
  }
  return [
    ((material[0] << 24) | (material[1] << 16) | (material[2] << 8) | material[3]) >>> 0,
    ((material[4] << 24) | (material[5] << 16) | (material[6] << 8) | material[7]) >>> 0,
    ((material[8] << 24) | (material[9] << 16) | (material[10] << 8) | material[11]) >>> 0,
    ((material[12] << 24) | (material[13] << 16) | (material[14] << 8) | material[15]) >>> 0,
  ];
}

/**
 * One 31-bit unbiased value from a 32-bit uint source: take the top 31 bits
 * (spec §9.2 "31 unbiased bits per 32-bit rand").
 *
 * @param {() => number} nextUint32
 * @returns {number} integer in [0, 2^31 - 1]
 */
export function rand31(nextUint32) {
  if (typeof nextUint32 !== 'function') {
    throw new TypeError('rand31 expects a uint32 source function');
  }
  return nextUint32() >>> 1;
}

/**
 * Unbiased integer in [0, max) via rejection sampling on 31-bit values, with a
 * bounded rejection cap so a broken source can never loop forever (spec §9.2;
 * QA §3 mod-bias rejection case).
 *
 * @param {number} max positive integer <= 2^31
 * @param {() => number} nextUint32 uint32 source
 * @param {number} [cap] max consecutive rejections (default 64)
 * @returns {number} integer in [0, max - 1]
 */
export function randBelow(max, nextUint32, cap = RAND31_REJECTION_CAP) {
  if (typeof nextUint32 !== 'function') {
    throw new TypeError('randBelow expects a uint32 source function');
  }
  if (!Number.isInteger(max) || max < 1 || max > RAND31_SPACE) {
    throw new RangeError('randBelow: max must be an integer in [1, 2^31]');
  }
  if (!Number.isInteger(cap) || cap < 1) {
    throw new RangeError('randBelow: cap must be a positive integer');
  }
  if (max === 1) return 0;
  const limit = RAND31_SPACE - (RAND31_SPACE % max);
  let x = rand31(nextUint32);
  let rejected = 0;
  while (x >= limit) {
    rejected += 1;
    if (rejected >= cap) {
      return x % max;
    }
    x = rand31(nextUint32);
  }
  return x % max;
}

/**
 * Deterministic PRNG from a seed (sfc32 state derived from 128 seed bits).
 * Same seed always produces the same stream; supports 32-char hex seeds
 * (including secureSeed() output) directly and hashes other non-empty seeds
 * with SHA-256.
 *
 * @param {string | Uint8Array} seed
 * @returns {{ nextUint32: () => number, rand31: () => number, randBelow: (max: number) => number }}
 */
export function createRng(seed) {
  const words = seedStateWords(seed);
  let a = words[0];
  let b = words[1];
  let c = words[2];
  let d = words[3];
  function nextUint32() {
    const t = (a + b) >>> 0;
    a = (b ^ (b >>> 9)) >>> 0;
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    d = (d + 1) >>> 0;
    const out = (t + d) >>> 0;
    c = (c + out) >>> 0;
    return out;
  }
  return Object.freeze({
    nextUint32,
    rand31() {
      return rand31(nextUint32);
    },
    randBelow(max) {
      return randBelow(max, nextUint32);
    },
  });
}

function assertIds(ids) {
  if (!Array.isArray(ids)) {
    throw new TypeError('ids must be an array');
  }
  const seen = new Set();
  for (const id of ids) {
    if (id === null || id === undefined) {
      throw new TypeError('ids must not contain null or undefined');
    }
    if (seen.has(id)) {
      throw new TypeError('ids must be unique');
    }
    seen.add(id);
  }
}

/**
 * Partial Fisher-Yates sample (spec §9.2 step 9): for i in 0..k-1 pick
 * j = i + randBelow(n - i) and swap ids[i], ids[j]. Only the first k slots are
 * selected; the returned array is a permutation of `ids` where:
 *   - result[0..min(n,k)-1] are the winners in draw/rank order;
 *   - result[min(n,k)..] are the remaining n-k ids in their original relative
 *     order (stable tail; QA partial-shuffle permutation property).
 * When k >= n every id wins, ranked by the full shuffle order. The input array
 * is never mutated.
 *
 * @param {Array<number | string>} ids ordered unique participant ids
 * @param {number} k requested winner count
 * @param {string | Uint8Array} seed 128-bit seed
 * @returns {Array<number | string>}
 */
export function fisherYatesSample(ids, k, seed) {
  assertIds(ids);
  if (!Number.isSafeInteger(k) || k < 0) {
    throw new RangeError('k must be a non-negative integer');
  }
  const rng = createRng(seed);
  const n = ids.length;
  const kk = Math.min(k, n);
  if (kk === 0) return ids.slice();
  const working = ids.slice();
  for (let i = 0; i < kk; i += 1) {
    const j = i + rng.randBelow(n - i);
    const tmp = working[i];
    working[i] = working[j];
    working[j] = tmp;
  }
  const winners = working.slice(0, kk);
  const winnerSet = new Set(winners);
  const remaining = ids.filter((id) => !winnerSet.has(id));
  return winners.concat(remaining);
}

/**
 * Deterministic audit replay: recomputes the exact partial-shuffle order for
 * (seed, ordered ids, k). Same result as fisherYatesSample(ids, k, seed).
 *
 * @param {string | Uint8Array} seed
 * @param {Array<number | string>} ids
 * @param {number} k
 * @returns {Array<number | string>}
 */
export function replay(seed, ids, k) {
  return fisherYatesSample(ids, k, seed);
}
