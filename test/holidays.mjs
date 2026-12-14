import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addEntry, occurrences } from '../lib/domain/schedule.js';
import { holidayList, holidayOn, holidaysBetween, isRestDay } from '../lib/foundation/holidays.js';
import { layout } from '../lib/foundation/ledger-paths.js';

// Public-holiday calendar: rest days cancel recurring classes, make-up workdays
// (调休补班) do not, and the shipped list is what the panel renders.
const fixture = mkdtempSync(join(tmpdir(), 'lanes-holidays-'));
try {
  assert.equal(isRestDay('2026-10-01'), true, 'National Day is a rest day');
  assert.equal(isRestDay('2026-10-07'), true, 'the last day of the National Day break is a rest day');
  assert.equal(isRestDay('2026-10-08'), false, 'the day after the break is ordinary');
  assert.equal(isRestDay('2026-10-10'), false, 'a make-up workday is not a rest day');
  assert.equal(holidayOn('2026-09-25')?.name, '中秋节');
  assert.equal(holidayOn('2026-12-03'), undefined);
  assert.ok(holidayList().length > 20, 'the shipped list covers several years of arrangement');

  const golden = holidaysBetween('2026-10-01', '2026-10-07');
  assert.equal(golden.length, 7, 'the National Day break spans seven days');
  assert.ok(golden.every((row) => row.rest === true));

  const L = layout(fixture);
  mkdirSync(L.base, { recursive: true });
  addEntry(L, { kind: 'course', title: '算法设计与分析', when: 'Mon 08:30-10:10', place: '教西B1-301', weeks: '1-20', termStart: '2026-08-31' });
  addEntry(L, { kind: 'course', title: '补课', when: 'Sat 08:30-10:10', place: '教西B1-301', weeks: '1-20', termStart: '2026-08-31' });

  const ordinary = occurrences(L, { from: '2026-09-28', to: '2026-09-28' });
  assert.equal(ordinary.length, 1, 'a normal Monday keeps its class');

  const holiday = occurrences(L, { from: '2026-10-05', to: '2026-10-05' });
  assert.equal(holiday.length, 0, 'a class falls away on a public holiday');

  const makeup = occurrences(L, { from: '2026-10-10', to: '2026-10-10' });
  assert.equal(makeup.length, 1, 'a make-up Saturday is still an ordinary teaching day');
  assert.equal(makeup[0].title, '补课');

  console.log('holidays: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
