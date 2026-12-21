// L1 unit suite for tgcloud/lib/time/tz.js (task 1.2).
// Covers QA §3 row 2: offset from "14:30" vs mocked UTC snapshots (positive/
// negative/half-hour: India +5:30, Iran +3:30, midnight wrap), mocked clock
// types, stored-offset DST behavior (used as-is per spec §20 D-note),
// local-wall-clock → UTC seconds round-trips, and Intl formatting for FA
// (Persian calendar), RU (24h), EN (locale default) per spec §13.
// Pure Node only (no SDK imports — T-BOUND).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_TZ_OFFSET_MIN,
  MIN_TZ_OFFSET_MIN,
  localToUnix,
  tzOffsetFromClockAnswer,
  unixToLocalFormat,
} from '../../../tgcloud/lib/time/tz.js';

function unix(year, month, day, hour = 0, minute = 0, second = 0) {
  return Date.UTC(year, month - 1, day, hour, minute, second) / 1000;
}

// ---------------------------------------------------------------------------
// tzOffsetFromClockAnswer
// ---------------------------------------------------------------------------

describe('tzOffsetFromClockAnswer', () => {
  test('positive, negative and half-hour offsets against a mocked UTC snapshot', () => {
    // Spec §6.3 sign check: UTC 11:00, user answers 14:30 → +210.
    assert.equal(tzOffsetFromClockAnswer('14:30', unix(2026, 9, 17, 11, 0)), 210);
    // India +5:30: UTC 09:00, user answers 14:30.
    assert.equal(tzOffsetFromClockAnswer('14:30', new Date(Date.UTC(2026, 8, 17, 9, 0))), 330);
    // Iran +3:30 (historic half-hour): UTC 10:30, user answers 14:00.
    assert.equal(tzOffsetFromClockAnswer('14:00', unix(2026, 9, 17, 10, 30)), 210);
    // UTC-5: UTC 19:30, user answers 14:30.
    assert.equal(tzOffsetFromClockAnswer('14:30', unix(2026, 9, 17, 19, 30)), -300);
    // Newfoundland -3:30 half-hour: UTC 17:30, user answers 14:00.
    assert.equal(tzOffsetFromClockAnswer('14:00', unix(2026, 9, 17, 17, 30)), -210);
    // UTC itself.
    assert.equal(tzOffsetFromClockAnswer('12:00', unix(2026, 9, 17, 12, 0)), 0);
  });

  test('normalizes across midnight into [-720, +840]', () => {
    // UTC 23:30, local 03:00 next day = +3:30 (not -20:30).
    assert.equal(tzOffsetFromClockAnswer('03:00', unix(2026, 9, 17, 23, 30)), 210);
    // UTC 00:30, local 20:00 previous day = -4:30 (not +19:30).
    assert.equal(tzOffsetFromClockAnswer('20:00', unix(2026, 9, 17, 0, 30)), -270);
    // UTC 20:00, local 01:00 next day = +5:00.
    assert.equal(tzOffsetFromClockAnswer('01:00', unix(2026, 9, 17, 20, 0)), 300);
    // Extreme boundaries: UTC+14 and UTC-12.
    assert.equal(tzOffsetFromClockAnswer('15:00', unix(2026, 9, 17, 1, 0)), 840);
    assert.equal(tzOffsetFromClockAnswer('00:00', unix(2026, 9, 17, 12, 0)), -720);
  });

  test('accepts unix seconds, unix milliseconds and Date snapshots equally', () => {
    const seconds = unix(2026, 9, 17, 9, 0);
    const millis = seconds * 1000;
    const date = new Date(millis);
    assert.equal(tzOffsetFromClockAnswer('14:30', seconds), 330);
    assert.equal(tzOffsetFromClockAnswer('14:30', millis), 330);
    assert.equal(tzOffsetFromClockAnswer('14:30', date), 330);
  });

  test('accepts Persian/Arabic digits, single-digit hour and surrounding spaces', () => {
    assert.equal(tzOffsetFromClockAnswer('۱۴:۳۰', unix(2026, 9, 17, 9, 0)), 330);
    assert.equal(tzOffsetFromClockAnswer('١٤:٣٠', unix(2026, 9, 17, 9, 0)), 330);
    assert.equal(tzOffsetFromClockAnswer(' 9:00 ', unix(2026, 9, 17, 3, 0)), 360);
  });

  test('returns null for malformed clock answers or snapshots', () => {
    const now = unix(2026, 9, 17, 9, 0);
    for (const bad of ['', '14', '14:3', '24:00', '14:60', '99:99', 'abc', '14.30', '14:30:00', '-1:00']) {
      assert.equal(tzOffsetFromClockAnswer(bad, now), null, bad);
    }
    assert.equal(tzOffsetFromClockAnswer(null, now), null);
    assert.equal(tzOffsetFromClockAnswer(1430, now), null);
    assert.equal(tzOffsetFromClockAnswer('14:30', NaN), null);
    assert.equal(tzOffsetFromClockAnswer('14:30', null), null);
    assert.equal(tzOffsetFromClockAnswer('14:30', '2026-09-17T09:00:00Z'), null);
    assert.equal(tzOffsetFromClockAnswer('14:30', new Date(NaN)), null);
    // Numbers beyond Date range produce an invalid Date → null.
    assert.equal(tzOffsetFromClockAnswer('14:30', 1e30), null);
  });
});

// ---------------------------------------------------------------------------
// localToUnix
// ---------------------------------------------------------------------------

describe('localToUnix', () => {
  test('converts local wall-clock to UTC seconds for positive/negative/half-hour offsets', () => {
    const spec = { year: 2026, month: 9, day: 30, hour: 18, minute: 0 };
    assert.equal(localToUnix(spec, 0), unix(2026, 9, 30, 18, 0));
    assert.equal(localToUnix(spec, 210), unix(2026, 9, 30, 14, 30)); // Iran +3:30
    assert.equal(localToUnix(spec, 330), unix(2026, 9, 30, 12, 30)); // India +5:30
    assert.equal(localToUnix(spec, -300), unix(2026, 9, 30, 23, 0)); // UTC-5
    assert.equal(localToUnix(spec, -210), unix(2026, 9, 30, 21, 30)); // UTC-3:30
  });

  test('defaults missing time fields to midnight and honors seconds', () => {
    assert.equal(localToUnix({ year: 2026, month: 1, day: 2 }, 0), unix(2026, 1, 2, 0, 0, 0));
    assert.equal(
      localToUnix({ year: 2026, month: 1, day: 2, hour: 3, minute: 4, second: 5 }, 0),
      unix(2026, 1, 2, 3, 4, 5),
    );
  });

  test('handles leap day, month lengths and year boundaries', () => {
    assert.equal(
      localToUnix({ year: 2028, month: 2, day: 29, hour: 12, minute: 0 }, 0),
      unix(2028, 2, 29, 12, 0),
    );
    assert.equal(
      localToUnix({ year: 2026, month: 12, day: 31, hour: 23, minute: 59 }, -60),
      unix(2027, 1, 1, 0, 59),
    );
    assert.equal(
      localToUnix({ year: 100, month: 1, day: 1 }, 0),
      Date.UTC(100, 0, 1) / 1000,
    );
    assert.equal(
      localToUnix({ year: 9999, month: 12, day: 31, hour: 23, minute: 59, second: 59 }, 0),
      unix(9999, 12, 31, 23, 59, 59),
    );
  });

  test('round-trips local wall-clock → UTC seconds for all offsets and local dates', () => {
    const offsets = [-720, -480, -300, -210, 0, 210, 330, 345, 840];
    const specs = [
      { year: 2026, month: 9, day: 30, hour: 18, minute: 0 },
      { year: 2028, month: 2, day: 29, hour: 23, minute: 59 },
      { year: 2026, month: 12, day: 31, hour: 0, minute: 0 },
      { year: 2027, month: 1, day: 1, hour: 12, minute: 30 },
    ];
    for (const offset of offsets) {
      for (const spec of specs) {
        const unixSeconds = localToUnix(spec, offset);
        const local = new Date((unixSeconds + offset * 60) * 1000);
        assert.equal(local.getUTCFullYear(), spec.year, `${offset} ${JSON.stringify(spec)}`);
        assert.equal(local.getUTCMonth() + 1, spec.month);
        assert.equal(local.getUTCDate(), spec.day);
        assert.equal(local.getUTCHours(), spec.hour);
        assert.equal(local.getUTCMinutes(), spec.minute);
      }
    }
  });

  test('rejects invalid specs and offsets with typed errors', () => {
    const ok = { year: 2026, month: 9, day: 30, hour: 18, minute: 0 };
    assert.throws(() => localToUnix(null, 0), TypeError);
    assert.throws(() => localToUnix('2026-09-30', 0), TypeError);
    for (const offset of [MIN_TZ_OFFSET_MIN - 1, MAX_TZ_OFFSET_MIN + 1, 1.5, NaN, '330']) {
      assert.throws(() => localToUnix(ok, offset), RangeError, `offset ${offset}`);
    }
    const badFields = [
      { ...ok, year: 99 },
      { ...ok, year: 10000 },
      { ...ok, year: 2026.5 },
      { ...ok, month: 0 },
      { ...ok, month: 13 },
      { ...ok, month: 1.5 },
      { ...ok, day: 0 },
      { ...ok, day: 31, month: 4 },
      { ...ok, day: 29, year: 2026, month: 2 },
      { ...ok, hour: -1 },
      { ...ok, hour: 24 },
      { ...ok, minute: -1 },
      { ...ok, minute: 60 },
      { ...ok, second: -1 },
      { ...ok, second: 60 },
    ];
    for (const spec of badFields) {
      assert.throws(() => localToUnix(spec, 0), RangeError, JSON.stringify(spec));
    }
  });
});

// ---------------------------------------------------------------------------
// unixToLocalFormat (Intl: FA Persian calendar, RU 24h, EN locale default)
// ---------------------------------------------------------------------------

describe('unixToLocalFormat', () => {
  // 2026-09-30 14:30 UTC; +3:30 → local 2026-09-30 18:00.
  const ts = unix(2026, 9, 30, 14, 30);

  test('RU formats 24-hour Gregorian date/time in local offset', () => {
    const formatted = unixToLocalFormat(ts, 210, 'ru');
    assert.match(formatted, /18:00/);
    assert.ok(formatted.includes('2026'));
    assert.ok(!/AM|PM/i.test(formatted));
    assert.ok(formatted.includes('сент'));
  });

  test('EN uses locale default (12-hour, Gregorian)', () => {
    const formatted = unixToLocalFormat(ts, 210, 'en');
    assert.ok(formatted.includes('Sep 30, 2026'));
    assert.ok(formatted.includes('6:00 PM'));
  });

  test('FA uses the Persian calendar and Persian digits', () => {
    const formatted = unixToLocalFormat(ts, 210, 'fa');
    assert.ok(formatted.includes('۱۴۰۵')); // Persian year 1405
    assert.ok(formatted.includes('مهر')); // Mehr
    assert.ok(formatted.includes('۱۸:۰۰'));
    assert.ok(/[۰-۹]/.test(formatted));
    assert.ok(!formatted.includes('2026'));
    // Same instant at UTC offset 0 still uses the Persian calendar.
    const utcFormatted = unixToLocalFormat(ts, 0, 'fa');
    assert.ok(utcFormatted.includes('۱۴۰۵'));
    assert.ok(utcFormatted.includes('۱۴:۳۰'));
  });

  test('applies the offset to the displayed wall-clock and rolls dates across midnight', () => {
    assert.match(unixToLocalFormat(ts, 0, 'ru'), /14:30/);
    assert.match(unixToLocalFormat(ts, -300, 'ru'), /09:30/);
    assert.match(unixToLocalFormat(ts, 330, 'ru'), /20:00/);
    const late = unix(2026, 9, 30, 23, 0);
    const rolled = unixToLocalFormat(late, 210, 'ru');
    assert.ok(rolled.includes('1 окт'), rolled);
    assert.match(rolled, /02:30/);
  });

  test('DST boundary: the stored offset is used as-is on every date', () => {
    // A US Eastern user captured -300 in winter; formatting a July instant
    // still applies -300 (not -240), per the documented fixed-offset rule.
    const summer = unix(2026, 7, 15, 16, 0);
    const formatted = unixToLocalFormat(summer, -300, 'ru');
    assert.match(formatted, /11:00/);
    assert.ok(formatted.includes('15 июл'));
    // Same stored offset applied to a winter instant also shifts exactly -5h.
    const winter = unix(2026, 1, 15, 16, 0);
    assert.match(unixToLocalFormat(winter, -300, 'ru'), /11:00/);
  });

  test('unknown language falls back to EN', () => {
    const formatted = unixToLocalFormat(ts, 0, 'de');
    assert.ok(formatted.includes('Sep 30, 2026'));
    assert.ok(formatted.includes('2:30 PM'));
  });

  test('validates unix and offset inputs', () => {
    assert.throws(() => unixToLocalFormat(NaN, 0, 'en'), TypeError);
    assert.throws(() => unixToLocalFormat(Infinity, 0, 'en'), TypeError);
    assert.throws(() => unixToLocalFormat('1700000000', 0, 'en'), TypeError);
    assert.throws(() => unixToLocalFormat(ts, 2000, 'en'), RangeError);
    assert.throws(() => unixToLocalFormat(ts, 1.5, 'en'), RangeError);
    assert.throws(() => unixToLocalFormat(1e20, 0, 'en'), RangeError);
  });
});
