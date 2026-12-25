// L1 unit suite for tgcloud/lib/text/parse.js + truncate.js (task 1.2).
// Covers QA §3 row 1: date phrases (30.09 18:00 / tomorrow 18:00 / in 3 days
// in fa/en/ru) with tz offset, all listed rejections with localized error
// keys, winner count 1..1000 boundaries, join button ≤40 emoji-aware chars,
// base64url start-param codec roundtrip/budget, channel refs, and QA §10
// emoji/bidi-safe truncation. Pure Node only (no SDK imports — T-BOUND).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  PARSE_ERROR_KEYS,
  parseChannelRef,
  parseDateTimePhrase,
  parseJoinButtonText,
  parseWinnerCount,
  startParamDecode,
  startParamEncode,
} from '../../../tgcloud/lib/text/parse.js';
import {
  graphemeLength,
  graphemes,
  safeCutPoint,
  truncate,
} from '../../../tgcloud/lib/text/truncate.js';

function unix(year, month, day, hour = 0, minute = 0, second = 0) {
  return Date.UTC(year, month - 1, day, hour, minute, second) / 1000;
}

const NOW = unix(2026, 9, 17, 10, 0); // 2026-09-17 10:00:00 UTC
const IRAN = 210; // +3:30
const INDIA = 330; // +5:30

function assertDateError(result, expectedKey) {
  assert.equal(result.unix, null);
  assert.equal(result.errorKey, expectedKey);
  assert.equal(typeof result.errorKey, 'string');
  assert.ok(result.errorKey.startsWith('wiz.'));
}

// ---------------------------------------------------------------------------
// parseDateTimePhrase
// ---------------------------------------------------------------------------

describe('parseDateTimePhrase — numeric dates (30.09 18:00)', () => {
  test('exact feature example converts to correct UTC with tz offset', () => {
    // Local 2026-09-30 18:00 at Iran +3:30 = 2026-09-30 14:30 UTC.
    assert.deepEqual(parseDateTimePhrase('30.09 18:00', 'en', IRAN, NOW), {
      unix: unix(2026, 9, 30, 14, 30),
      errorKey: null,
    });
    // Same phrase with UTC offset 0, +5:30 (India) and -5:00.
    assert.equal(parseDateTimePhrase('30.09 18:00', 'en', 0, NOW).unix, unix(2026, 9, 30, 18, 0));
    assert.equal(parseDateTimePhrase('30.09 18:00', 'en', INDIA, NOW).unix, unix(2026, 9, 30, 12, 30));
    assert.equal(parseDateTimePhrase('30.09 18:00', 'en', -300, NOW).unix, unix(2026, 9, 30, 23, 0));
  });

  test('numeric date works in fa and ru with localized digits/connectors', () => {
    const expected = unix(2026, 9, 30, 14, 30);
    assert.equal(parseDateTimePhrase('30.09 18:00', 'fa', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('30.09 18:00', 'ru', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('۳۰.۰۹ ۱۸:۰۰', 'fa', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('٣٠.٠٩ ١٨:٠٠', 'fa', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('30/09 18:00', 'ru', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('30.09 ساعت 18:00', 'fa', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('30.09 в 18:00', 'ru', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('30.09 at 18:00', 'en', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('30.09, 18:00', 'en', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('  30.09   18:00  ', 'en', IRAN, NOW).unix, expected);
  });

  test('explicit year and leap-day validation', () => {
    assert.equal(
      parseDateTimePhrase('30.09.2026 18:00', 'en', 0, NOW).unix,
      unix(2026, 9, 30, 18, 0),
    );
    assert.equal(
      parseDateTimePhrase('29.02.2028 12:30', 'ru', 0, NOW).unix,
      unix(2028, 2, 29, 12, 30),
    );
    // 2026 is not a leap year.
    assertDateError(
      parseDateTimePhrase('29.02.2026 12:30', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateFormat,
    );
    // Leap-year century rules (2100 is divisible by 100 but not 400 → not leap).
    assertDateError(
      parseDateTimePhrase('29.02.2100 12:00', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateFormat,
    );
    // Explicit past year rejected.
    assertDateError(
      parseDateTimePhrase('01.01.2020 10:00', 'en', 0, NOW),
      PARSE_ERROR_KEYS.datePast,
    );
    assertDateError(
      parseDateTimePhrase('30.09.1969 18:00', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
  });

  test('month lengths and boundaries (31-day, 30-day, February, year rollover)', () => {
    assert.equal(parseDateTimePhrase('31.12 23:59', 'en', 0, NOW).unix, unix(2026, 12, 31, 23, 59));
    assert.equal(parseDateTimePhrase('01.10 00:00', 'en', 0, NOW).unix, unix(2026, 10, 1, 0, 0));
    assertDateError(parseDateTimePhrase('31.04 10:00', 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase('31.02 10:00', 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase('32.13 18:00', 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase('00.09 18:00', 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase('30.00 18:00', 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase('30.13 18:00', 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    // Leap-year divisibility branches for day-count helper.
    assertDateError(parseDateTimePhrase('31.04.2028 10:00', 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    assert.equal(
      parseDateTimePhrase('30.04.2028 10:00', 'en', 0, NOW).unix,
      unix(2028, 4, 30, 10, 0),
    );
  });

  test('rejects invalid times (99:99, 24:00, etc.) with a localized time key', () => {
    for (const phrase of ['30.09 99:99', '30.09 24:00', '30.09 12:60', '30.09 25:01']) {
      assertDateError(parseDateTimePhrase(phrase, 'en', 0, NOW), PARSE_ERROR_KEYS.timeFormat);
    }
    assertDateError(
      parseDateTimePhrase('tomorrow 99:99', 'en', 0, NOW),
      PARSE_ERROR_KEYS.timeFormat,
    );
    assertDateError(
      parseDateTimePhrase('فردا ۲۴:۰۰', 'fa', 0, NOW),
      PARSE_ERROR_KEYS.timeFormat,
    );
  });

  test('rejects past dates (same-year inferred year, no implicit rollover)', () => {
    // NOW is 2026-09-17 10:00 UTC.
    assertDateError(parseDateTimePhrase('17.09 09:00', 'en', 0, NOW), PARSE_ERROR_KEYS.datePast);
    assertDateError(parseDateTimePhrase('16.09 12:00', 'en', 0, NOW), PARSE_ERROR_KEYS.datePast);
    assertDateError(parseDateTimePhrase('01.01 10:00', 'en', 0, NOW), PARSE_ERROR_KEYS.datePast);
    // Exact now is not a valid future schedule.
    assertDateError(parseDateTimePhrase('17.09 10:00', 'en', 0, NOW), PARSE_ERROR_KEYS.datePast);
    // One minute later is accepted.
    assert.equal(parseDateTimePhrase('17.09 10:01', 'en', 0, NOW).unix, unix(2026, 9, 17, 10, 1));
  });

  test('inferred year uses the local calendar year, not UTC year', () => {
    // 2026-12-31 23:30 UTC with +3:30 is already 2027-01-01 local.
    const localNewYear = unix(2026, 12, 31, 23, 30);
    const result = parseDateTimePhrase('01.01 18:00', 'en', IRAN, localNewYear);
    assert.equal(result.unix, unix(2027, 1, 1, 14, 30));
    // Same instant in UTC still treats 01.01 as 2026 (past) → rejected.
    assertDateError(
      parseDateTimePhrase('01.01 18:00', 'en', 0, localNewYear),
      PARSE_ERROR_KEYS.datePast,
    );
  });

  test('rejects malformed phrases with date-format key', () => {
    const bad = [
      '',
      '   ',
      'next week',
      'tomorrow',
      '30.09',
      '30.09 18',
      '30.09 18:00 extra',
      '2026-09-30 18:00',
      '30.09.26 18:00',
      'aa.bb 18:00',
      '30.09 18:00:00',
    ];
    for (const phrase of bad) {
      assertDateError(parseDateTimePhrase(phrase, 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    }
    assertDateError(parseDateTimePhrase(null, 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase(42, 'en', 0, NOW), PARSE_ERROR_KEYS.dateFormat);
  });

  test('validates nowUnix, offset and overflow guards', () => {
    assertDateError(parseDateTimePhrase('30.09 18:00', 'en', 0, NaN), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase('30.09 18:00', 'en', 0, 1.5), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(parseDateTimePhrase('30.09 18:00', 'en', 0, -5), PARSE_ERROR_KEYS.dateFormat);
    assertDateError(
      parseDateTimePhrase('30.09 18:00', 'en', 2000, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
    assertDateError(
      parseDateTimePhrase('30.09 18:00', 'en', -721, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
    assertDateError(
      parseDateTimePhrase('in 9999999999999999 days', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
    assertDateError(
      parseDateTimePhrase('in 999999999999 days', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
    // Overflow past year 9999.
    assertDateError(
      parseDateTimePhrase('in 365000000 days', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
  });
});

describe('parseDateTimePhrase — tomorrow / завтра / فردا', () => {
  test('bare time, in N hours, and tomorrow phrases from the schedule hint', () => {
    assert.equal(parseDateTimePhrase('in 2 hours', 'en', 0, NOW).unix, NOW + 7200);
    assert.equal(parseDateTimePhrase('через 2 часа', 'ru', 0, NOW).unix, NOW + 7200);
    assert.equal(parseDateTimePhrase('2 ساعت دیگر', 'fa', 0, NOW).unix, NOW + 7200);
    const laterToday = parseDateTimePhrase('18:00', 'en', 0, NOW);
    assert.equal(laterToday.errorKey, null);
    assert.ok(laterToday.unix > NOW);
    assert.equal(parseDateTimePhrase('tomorrow 18:00', 'en', 0, NOW).unix, unix(2026, 9, 18, 18, 0));
  });

  test('tomorrow 18:00 works in en, ru, fa', () => {
    // NOW local = 2026-09-17 13:30 at +3:30; tomorrow = 2026-09-18 18:00 local = 14:30 UTC.
    assert.equal(parseDateTimePhrase('tomorrow 18:00', 'en', IRAN, NOW).unix, unix(2026, 9, 18, 14, 30));
    assert.equal(parseDateTimePhrase('завтра 18:00', 'ru', IRAN, NOW).unix, unix(2026, 9, 18, 14, 30));
    assert.equal(parseDateTimePhrase('فردا 18:00', 'fa', IRAN, NOW).unix, unix(2026, 9, 18, 14, 30));
    // Offset 0 snapshot.
    assert.equal(parseDateTimePhrase('tomorrow 18:00', 'en', 0, NOW).unix, unix(2026, 9, 18, 18, 0));
  });

  test('language variants with connectors, digits and punctuation', () => {
    assert.equal(
      parseDateTimePhrase('Tomorrow, at 18:00', 'en', 0, NOW).unix,
      unix(2026, 9, 18, 18, 0),
    );
    assert.equal(
      parseDateTimePhrase('завтра в 18:00', 'ru', 0, NOW).unix,
      unix(2026, 9, 18, 18, 0),
    );
    assert.equal(
      parseDateTimePhrase('فردا ساعت ۱۸:۰۰', 'fa', 0, NOW).unix,
      unix(2026, 9, 18, 18, 0),
    );
  });

  test('uses local tomorrow when UTC is already on the previous/next date', () => {
    // 2026-09-17 22:00 UTC +3:30 = 2026-09-18 01:30 local → tomorrow = Sep 19 local.
    const late = unix(2026, 9, 17, 22, 0);
    assert.equal(
      parseDateTimePhrase('tomorrow 18:00', 'en', IRAN, late).unix,
      unix(2026, 9, 19, 14, 30),
    );
    // Month/year rollover: 2026-12-31 10:00 UTC → tomorrow is 2027-01-01.
    const nye = unix(2026, 12, 31, 10, 0);
    assert.equal(
      parseDateTimePhrase('tomorrow 09:30', 'en', 0, nye).unix,
      unix(2027, 1, 1, 9, 30),
    );
  });

  test('success at midnight and overflow guard at year 9999 rollover', () => {
    assertDateError(
      parseDateTimePhrase('tomorrow 24:00', 'en', 0, NOW),
      PARSE_ERROR_KEYS.timeFormat,
    );
    assert.equal(
      parseDateTimePhrase('завтра 00:00', 'ru', 0, NOW).unix,
      unix(2026, 9, 18, 0, 0),
    );
    // Tomorrow would fall in year 10000, outside localToUnix's range.
    const lastDay = unix(9999, 12, 31, 10, 0);
    assertDateError(
      parseDateTimePhrase('tomorrow 18:00', 'en', 0, lastDay),
      PARSE_ERROR_KEYS.dateOverflow,
    );
  });
});

describe('parseDateTimePhrase — in N days', () => {
  test('in 3 days works in en, ru, fa', () => {
    const expected = NOW + 3 * 86400;
    assert.equal(parseDateTimePhrase('in 3 days', 'en', 0, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('in 3 days', 'ru', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('in 3 days', 'fa', IRAN, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('через 3 дня', 'ru', 0, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('3 روز دیگر', 'fa', 0, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('۳ روز دیگر', 'fa', 0, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('در 3 روز', 'fa', 0, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('تا 3 روز دیگر', 'fa', 0, NOW).unix, expected);
    assert.equal(parseDateTimePhrase('3 روز بعد', 'fa', 0, NOW).unix, expected);
  });

  test('singular/plural variants and boundaries', () => {
    assert.equal(parseDateTimePhrase('in 1 day', 'en', 0, NOW).unix, NOW + 86400);
    assert.equal(parseDateTimePhrase('in 1 days', 'en', 0, NOW).unix, NOW + 86400);
    assert.equal(parseDateTimePhrase('через 1 день', 'ru', 0, NOW).unix, NOW + 86400);
    assert.equal(parseDateTimePhrase('через 5 дней', 'ru', 0, NOW).unix, NOW + 5 * 86400);
    assert.equal(parseDateTimePhrase('in 7 days', 'en', 0, NOW).unix, NOW + 7 * 86400);
    assert.equal(parseDateTimePhrase('in +3 days', 'en', 0, NOW).unix, NOW + 3 * 86400);
  });

  test('rejects negative, zero and overflowing day offsets', () => {
    assertDateError(parseDateTimePhrase('in -1 days', 'en', 0, NOW), PARSE_ERROR_KEYS.datePast);
    assertDateError(parseDateTimePhrase('in 0 days', 'en', 0, NOW), PARSE_ERROR_KEYS.datePast);
    assertDateError(parseDateTimePhrase('через -2 дня', 'ru', 0, NOW), PARSE_ERROR_KEYS.datePast);
    assertDateError(parseDateTimePhrase('-1 روز دیگر', 'fa', 0, NOW), PARSE_ERROR_KEYS.datePast);
    assertDateError(
      parseDateTimePhrase('in 9999999999999999 days', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
    // Formula branch: in N days with an offset still uses UTC seconds deltas.
    assertDateError(
      parseDateTimePhrase('in 3650000 days', 'en', 0, NOW),
      PARSE_ERROR_KEYS.dateOverflow,
    );
  });
});

// ---------------------------------------------------------------------------
// parseWinnerCount
// ---------------------------------------------------------------------------

describe('parseWinnerCount', () => {
  test('accepts integers 1..1000 (including presets and boundaries)', () => {
    for (const n of [1, 3, 5, 10, 20, 30, 50, 100, 500, 1000]) {
      assert.deepEqual(parseWinnerCount(String(n)), { value: n, errorKey: null });
    }
    assert.equal(parseWinnerCount(' 250 ').value, 250);
    assert.equal(parseWinnerCount('007').value, 7);
    assert.equal(parseWinnerCount('۵۰').value, 50);
    assert.equal(parseWinnerCount(10).value, 10);
  });

  test('rejects 0, 1001, 2.5, -3, abc and malformed values', () => {
    for (const bad of ['0', '1001', '2.5', '-3', 'abc', '', '   ', '1 0', '1e3', '+3', '5.', '0x10', '1,000']) {
      assert.deepEqual(parseWinnerCount(bad), {
        value: null,
        errorKey: PARSE_ERROR_KEYS.winners,
      });
    }
    assert.equal(parseWinnerCount(null).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(undefined).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(2.5).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(-3).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(1001).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(0).errorKey, PARSE_ERROR_KEYS.winners);
  });
});

// ---------------------------------------------------------------------------
// parseJoinButtonText
// ---------------------------------------------------------------------------

describe('parseJoinButtonText', () => {
  test('trims and accepts text up to 40 chars', () => {
    assert.deepEqual(parseJoinButtonText('  Join  '), { value: 'Join', errorKey: null });
    assert.deepEqual(parseJoinButtonText('Claim the gift'), {
      value: 'Claim the gift',
      errorKey: null,
    });
    const forty = 'a'.repeat(40);
    assert.deepEqual(parseJoinButtonText(forty), { value: forty, errorKey: null });
    assert.deepEqual(parseJoinButtonText(` ${forty} `), { value: forty, errorKey: null });
  });

  test('rejects empty, whitespace-only, non-string and 41 chars', () => {
    for (const bad of ['', '   ', '\n\t']) {
      assert.deepEqual(parseJoinButtonText(bad), {
        value: null,
        errorKey: PARSE_ERROR_KEYS.joinEmpty,
      });
    }
    assert.deepEqual(parseJoinButtonText(null), {
      value: null,
      errorKey: PARSE_ERROR_KEYS.joinEmpty,
    });
    assert.deepEqual(parseJoinButtonText('b'.repeat(41)), {
      value: null,
      errorKey: PARSE_ERROR_KEYS.joinTooLong,
    });
  });

  test('is emoji-length aware and never cuts mid-emoji', () => {
    // 40 emoji accepted; 41 rejected.
    const emoji40 = '😀'.repeat(40);
    const emoji41 = '😀'.repeat(41);
    assert.deepEqual(parseJoinButtonText(emoji40), { value: emoji40, errorKey: null });
    assert.equal(parseJoinButtonText(emoji41).errorKey, PARSE_ERROR_KEYS.joinTooLong);

    // ZWJ family emoji is one grapheme (11 UTF-16 code units each).
    const family40 = '👨‍👩‍👧‍👦'.repeat(40);
    assert.ok(family40.length > 40);
    assert.deepEqual(parseJoinButtonText(family40), { value: family40, errorKey: null });
    assert.equal(
      parseJoinButtonText('👨‍👩‍👧‍👦'.repeat(41)).errorKey,
      PARSE_ERROR_KEYS.joinTooLong,
    );

    // Mixed FA + ZWJ emoji + combining marks counts graphemes (33 graphemes).
    const mixed = 'شرکت کن 👨‍👩‍👧‍👦 e\u0301'.repeat(3);
    assert.ok(mixed.length > 40);
    const result = parseJoinButtonText(mixed);
    assert.equal(result.errorKey, null);
    assert.equal(result.value, mixed.trim());
    assert.equal(graphemeLength(mixed), 33);
  });
});

// ---------------------------------------------------------------------------
// startParamEncode / startParamDecode
// ---------------------------------------------------------------------------

describe('startParamEncode / startParamDecode', () => {
  test('base64url roundtrip for all /start payload kinds', () => {
    const payloads = ['ref_abc123', 'gw_1024', 'addchannel', 'addgroup', 'ref_AbC_09-x', 'a', 'ab', 'abc'];
    for (const payload of payloads) {
      const encoded = startParamEncode(payload);
      assert.match(encoded, /^[A-Za-z0-9_-]+$/);
      assert.ok(!encoded.includes('='));
      assert.ok(encoded.length <= 64);
      assert.equal(startParamDecode(encoded), payload);
      // Codec matches standard base64url (Node Buffer available only in tests).
      assert.equal(encoded, Buffer.from(payload, 'utf8').toString('base64url'));
      assert.equal(startParamDecode(Buffer.from(payload, 'utf8').toString('base64url')), payload);
    }
  });

  test('roundtrips unicode (2/3/4-byte UTF-8) and replaces lone surrogates', () => {
    const cases = ['سلام', 'Привет', 'café', '🎁', 'ref_سلام_🎁_0', 'a\u0000b'];
    for (const payload of cases) {
      const encoded = startParamEncode(payload);
      assert.equal(startParamDecode(encoded), payload);
      assert.equal(encoded, Buffer.from(payload, 'utf8').toString('base64url'));
    }
    // Lone high surrogate and lone low surrogate become U+FFFD.
    const high = startParamEncode('a\ud83cb');
    assert.equal(startParamDecode(high), 'a\ufffdb');
    const low = startParamEncode('a\udc00b');
    assert.equal(startParamDecode(low), 'a\ufffdb');
  });

  test('enforces the 64-character encoded budget', () => {
    // 48 ASCII bytes → 64 base64url chars (allowed); 49 bytes → 66 (rejected).
    const ok48 = 'x'.repeat(48);
    assert.equal(startParamEncode(ok48).length, 64);
    assert.equal(startParamDecode(startParamEncode(ok48)), ok48);
    assert.throws(() => startParamEncode('x'.repeat(49)), RangeError);
    assert.equal(startParamDecode('A'.repeat(65)), null);
  });

  test('validates encode input', () => {
    assert.throws(() => startParamEncode(''), TypeError);
    assert.throws(() => startParamEncode(null), TypeError);
    assert.throws(() => startParamEncode(123), TypeError);
  });

  test('decode returns null for malformed/base64url-invalid input', () => {
    assert.equal(startParamDecode(''), null);
    assert.equal(startParamDecode(null), null);
    assert.equal(startParamDecode(123), null);
    assert.equal(startParamDecode('abc='), null);
    assert.equal(startParamDecode('ab!c'), null);
    assert.equal(startParamDecode('A'), null); // length % 4 === 1
    assert.equal(startParamDecode('AB'), null); // non-zero trailing bits (non-canonical)
    assert.equal(startParamDecode('AAAA'), '\u0000\u0000\u0000');
  });

  test('decode rejects invalid UTF-8 byte sequences', () => {
    const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
    const invalid = [
      [0x80], // invalid leading byte
      [0xc0, 0x80], // overlong 2-byte
      [0xc2], // truncated 2-byte
      [0xc2, 0x00], // bad continuation 2-byte
      [0xe0, 0xa0], // truncated 3-byte
      [0xe0, 0x80, 0x80], // overlong 3-byte
      [0xe0, 0x00, 0x80], // bad continuation 3-byte
      [0xed, 0xa0, 0x80], // surrogate code point
      [0xf0, 0x9f, 0x98], // truncated 4-byte
      [0xf0, 0x9f, 0x00, 0x80], // bad continuation 4-byte
      [0xf0, 0x80, 0x80, 0x80], // overlong 4-byte
      [0xf4, 0x90, 0x80, 0x80], // > U+10FFFF
      [0xf8, 0x88, 0x80, 0x80], // invalid lead byte
    ];
    for (const bytes of invalid) {
      assert.equal(startParamDecode(b64(bytes)), null, `expected null for ${bytes}`);
    }
    // Sanity: valid UTF-8 samples in the same helper still decode.
    assert.equal(startParamDecode(b64([0xc3, 0xa9])), 'é');
    assert.equal(startParamDecode(b64([0xe2, 0x82, 0xac])), '€');
    assert.equal(startParamDecode(b64([0xf0, 0x9f, 0x8e, 0x81])), '🎁');
  });
});

// ---------------------------------------------------------------------------
// parseChannelRef
// ---------------------------------------------------------------------------

describe('parseChannelRef', () => {
  test('parses @username without @', () => {
    assert.deepEqual(parseChannelRef('@mychannel'), {
      kind: 'username',
      value: 'mychannel',
      errorKey: null,
    });
    assert.deepEqual(parseChannelRef('  @a  '), {
      kind: 'username',
      value: 'a',
      errorKey: null,
    });
    assert.equal(parseChannelRef('@_bad').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('@bad-name').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('@').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('mychannel').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('@bad name').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('@' + 'a'.repeat(33)).errorKey, PARSE_ERROR_KEYS.channelRef);
  });

  test('parses numeric -100… channel ids as numbers', () => {
    assert.deepEqual(parseChannelRef('-1001234567890'), {
      kind: 'tg_id',
      value: -1001234567890,
      errorKey: null,
    });
    assert.equal(parseChannelRef('-123').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('123456').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('-100').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(parseChannelRef('-100abc').errorKey, PARSE_ERROR_KEYS.channelRef);
    assert.equal(
      parseChannelRef('-100999999999999999999999').errorKey,
      PARSE_ERROR_KEYS.channelRef,
    );
  });

  test('parses t.me / telegram.me links incl. invite hashes and normalizes', () => {
    const link = (input, expected) => {
      assert.deepEqual(parseChannelRef(input), {
        kind: 'link',
        value: expected,
        errorKey: null,
      });
    };
    link('t.me/mychannel', 'https://t.me/mychannel');
    link('https://t.me/mychannel', 'https://t.me/mychannel');
    link('http://www.telegram.me/mychannel/', 'https://t.me/mychannel');
    link('telegram.dog/mychannel?foo=1', 'https://t.me/mychannel');
    link('https://t.me/mychannel/123', 'https://t.me/mychannel/123');
    link('t.me/c/1234567890/42', 'https://t.me/c/1234567890/42');
    link('t.me/c/1234567890', 'https://t.me/c/1234567890');
    link('t.me/+AbC_123', 'https://t.me/+AbC_123');
    link('https://t.me/joinchat/AbC_123', 'https://t.me/+AbC_123');
    link('t.me/joinchat/+AbC_123', 'https://t.me/+AbC_123');
  });

  test('rejects invalid links and non-channel text', () => {
    const bad = [
      '',
      '   ',
      'https://example.com/mychannel',
      't.me/',
      't.me/+',
      't.me/joinchat/',
      't.me/c/abc',
      't.me/c/123/abc',
      't.me/c/123/45/6',
      't.me/user/1/2',
      't.me/user/abc',
      't.me/+bad hash',
      't.me/+' + 'a'.repeat(65),
      'hello world',
      null,
      123,
      undefined,
    ];
    for (const input of bad) {
      assert.deepEqual(parseChannelRef(input), {
        kind: null,
        value: null,
        errorKey: PARSE_ERROR_KEYS.channelRef,
      });
    }
  });

  test('parses forwarded message/chat payload objects', () => {
    assert.deepEqual(
      parseChannelRef({
        forward_from_chat: {
          id: -1001234567890,
          username: 'MyChannel',
          title: 'My Channel',
          type: 'channel',
        },
      }),
      {
        kind: 'forward_payload',
        value: {
          tgChatId: -1001234567890,
          username: 'MyChannel',
          title: 'My Channel',
          type: 'channel',
        },
        errorKey: null,
      },
    );
    assert.deepEqual(
      parseChannelRef({
        forwardFromChat: { id: '-1001234', username: '@Chan' },
      }).value,
      { tgChatId: -1001234, username: 'Chan', title: null, type: null },
    );
    // Raw chat object and message.chat fallback; bad username degrades to null.
    assert.deepEqual(parseChannelRef({ id: 55, username: 'bad-name', title: 'T', type: 'group' }).value, {
      tgChatId: 55,
      username: null,
      title: 'T',
      type: 'group',
    });
    assert.deepEqual(parseChannelRef({ chat: { id: -10099, title: 'Group', type: 'supergroup' } }).value, {
      tgChatId: -10099,
      username: null,
      title: 'Group',
      type: 'supergroup',
    });
    assert.deepEqual(parseChannelRef({ tgChatId: '123', username: 'ok' }).value, {
      tgChatId: 123,
      username: 'ok',
      title: null,
      type: null,
    });
    // Invalid payloads.
    for (const bad of [{}, { id: 0 }, { id: 'abc' }, { forward_from_chat: {} }, { id: 1.5 }]) {
      assert.deepEqual(parseChannelRef(bad), {
        kind: null,
        value: null,
        errorKey: PARSE_ERROR_KEYS.channelRef,
      });
    }
  });
});

// ---------------------------------------------------------------------------
// truncate.js — emoji-aware, bidi-safe truncation (QA §10)
// ---------------------------------------------------------------------------

function hasLoneSurrogate(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

describe('truncate.js — grapheme/emoji-aware truncation', () => {
  test('graphemes/graphemeLength/safeCutPoint basics', () => {
    assert.deepEqual(graphemes(''), []);
    assert.deepEqual(graphemes(null), []);
    assert.deepEqual(graphemes('ab'), ['a', 'b']);
    assert.equal(graphemeLength('hello'), 5);
    assert.equal(graphemeLength(null), 0);
    assert.equal(safeCutPoint('', 3), 0);
    assert.equal(safeCutPoint(null, 3), 0);
    assert.equal(safeCutPoint('abc', 0), 0);
    assert.equal(safeCutPoint('abc', -1), 0);
    assert.equal(safeCutPoint('abc', NaN), 0);
    assert.equal(safeCutPoint('abc', 10), 3);
    assert.equal(safeCutPoint('a😀b', 2), 3);
    assert.equal(safeCutPoint('a😀b', 1.9), 1);
  });

  test('truncate returns unchanged short strings and handles degenerate limits', () => {
    assert.equal(truncate('hello', 5), 'hello');
    assert.equal(truncate('hello', 10), 'hello');
    assert.equal(truncate('', 5), '');
    assert.equal(truncate(null, 5), '');
    assert.equal(truncate(123, 5), '');
    assert.equal(truncate('hello', 0), '');
    assert.equal(truncate('hello', -3), '');
    assert.equal(truncate('hello', NaN), '');
    assert.equal(truncate('hello', Infinity), '');
  });

  test('truncates ASCII with ellipsis and respects the exact grapheme budget', () => {
    assert.equal(truncate('hello world', 5), 'hell…');
    assert.equal(truncate('abcdef', 1), '…');
    assert.equal(graphemeLength(truncate('hello world', 5)), 5);
  });

  test('never splits emoji, ZWJ families, flags, modifiers, combining marks or keycaps', () => {
    const family = '👨‍👩‍👧‍👦';
    assert.equal(truncate(`${family}abc`, 3), `${family}a…`);
    assert.equal(truncate('😀😀😀', 2), '😀…');
    assert.equal(truncate('👍🏽x👍🏽y', 3), '👍🏽x…');
    assert.equal(truncate('🇮🇷🇷🇺🇺🇸', 2), '🇮🇷…');
    assert.equal(truncate('1️⃣2️⃣3️⃣', 2), '1️⃣…');
    assert.equal(truncate('e\u0301e\u0301e\u0301', 2), 'e\u0301…');
    const cases = [
      truncate('👨‍👩‍👧‍👦abc', 2),
      truncate('😀😀😀😀😀', 3),
      truncate('👍🏽👍🏽👍🏽', 2),
      truncate('🇮🇷🇷🇺', 1),
    ];
    for (const value of cases) {
      assert.equal(hasLoneSurrogate(value), false, value);
      assert.ok(graphemeLength(value) <= 3);
    }
  });

  test('supports custom ellipsis string and options object, degrading safely', () => {
    assert.equal(truncate('abcdef', 4, '...'), 'a...');
    assert.equal(truncate('abcdef', 2, '...'), 'ab'); // ellipsis cannot fit
    assert.equal(truncate('abcdef', 4, { ellipsis: '~' }), 'abc~');
    assert.equal(truncate('abcdefgh', 5, { ellipsis: '..' }), 'abc..');
    assert.equal(truncate('abcdef', 4, { ellipsis: 5 }), 'abc…');
    assert.equal(truncate('abcdef', 4, null), 'abc…');
  });

  test('trims dangling whitespace and joiners at the cut point', () => {
    assert.equal(truncate('ab   cdef', 4), 'ab…');
    assert.equal(truncate('ab\u200Dcdef', 2), 'a…'); // 'a' + cluster 'b‍' drops trailing ZWJ
    assert.equal(truncate('ab\u200Ccdef', 3), 'ab…');
    assert.equal(truncate('ab\u00ADcdef', 3), 'ab…');
    assert.equal(truncate('abc   def', 5), 'abc…');
    assert.equal(truncate('   abcdef', 5), '   a…');
  });

  test('is bidi-safe: drops unclosed isolates and keeps balanced ones intact', () => {
    const rli = '\u2067';
    const pdi = '\u2069';
    const isolated = `abc${rli}שלום${pdi}xyz`;
    // budget 6 cuts inside the RLI isolate → cut before the opener.
    assert.equal(truncate(isolated, 7), 'abc…');
    // budget 9 still leaves the PDI outside → still before opener.
    assert.equal(truncate(isolated, 10), `abc${rli}שלום${pdi}…`);
    // Mixed FA + Latin channel title: result is a clean grapheme prefix + ellipsis.
    const mixed = 'کانال My Channel خیلی طولانی است';
    const cut = truncate(mixed, 12);
    assert.equal(graphemeLength(cut), 12);
    assert.ok(cut.endsWith('…'));
    assert.equal(hasLoneSurrogate(cut), false);
    assert.ok(cut.startsWith('کانال My Ch'));
    // No dangling ZWJ/ZWNJ/whitespace right before the ellipsis.
    assert.ok(!/[\s\u200C\u200D\u00AD]…$/u.test(cut));
  });

  test('pure-JS fallback segmentation handles graphemes without Intl.Segmenter', () => {
    const original = Intl.Segmenter;
    try {
      Intl.Segmenter = undefined;
      assert.deepEqual(graphemes(''), []);
      assert.deepEqual(graphemes('ab'), ['a', 'b']);
      assert.deepEqual(graphemes('e\u0301x'), ['e\u0301', 'x']);
      assert.deepEqual(graphemes('👍🏽x'), ['👍🏽', 'x']);
      assert.deepEqual(graphemes('🇮🇷🇷🇺'), ['🇮🇷', '🇷🇺']);
      assert.deepEqual(graphemes('1\uFE0F\u20E3x'), ['1\uFE0F\u20E3', 'x']);
      assert.deepEqual(graphemes('a\u200Dbx'), ['a\u200Db', 'x']);
      assert.deepEqual(graphemes('a\u200D'), ['a\u200D']);
      assert.deepEqual(graphemes('🇮🇷🇮'), ['🇮🇷', '🇮']);
      assert.deepEqual(graphemes('👨‍👩‍👧‍👦x'), ['👨‍👩‍👧‍👦', 'x']);
      assert.equal(safeCutPoint('a😀b', 2), 3);
      assert.equal(truncate('👨‍👩‍👧‍👦abc', 3), '👨‍👩‍👧‍👦a…');
    } finally {
      Intl.Segmenter = original;
    }
  });
});
