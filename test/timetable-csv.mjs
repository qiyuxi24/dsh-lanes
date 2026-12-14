import assert from 'node:assert/strict';

import { normalizeDate, normalizeDay, normalizeTime, parseTable, parseTimetable } from '../lib/domain/timetable-csv.js';

// A header row in Chinese, tab-separated (what a spreadsheet "paste" gives).
const tsv = [
  '课程名称\t星期\t开始\t结束\t周次\t地点\t类型',
  '高等数学\t周一\t8:00\t09:40\t1-16\t教西A101\tcourse',
  '大学物理（下）\t周三\t14:00\t15:40\teven:2-16\t教西B203\t',
  '期末考试\t\t\t\t\t\t',
].join('\n');

const parsed = parseTimetable(tsv);
assert.equal(parsed.entries.length, 2, 'two good rows must parse');
assert.equal(parsed.entries[0].line, 'Mon 08:00-09:40 | 教西A101 | 1-16');
assert.equal(parsed.entries[0].kind, 'course', 'a blank kind defaults to course');
assert.equal(parsed.entries[1].line, 'Wed 14:00-15:40 | 教西B203 | even:2-16');
assert.equal(parsed.errors.length, 1, 'the row with no day is reported');
assert.equal(parsed.errors[0].row, 4);

// Comma CSV with a quoted field that itself contains a comma.
const csv = [
  'title,date,start,end,place',
  '"线性代数, 重修",2026/12/16,10:30,12:30,"教西B1-203, 长安"',
].join('\n');
const oneOff = parseTimetable(csv);
assert.equal(oneOff.entries.length, 1);
assert.equal(oneOff.entries[0].title, '线性代数, 重修');
assert.equal(oneOff.entries[0].line, '2026-12-16 10:30-12:30 | 教西B1-203, 长安');

// Helpers are strict rather than creative.
assert.equal(normalizeDay('星期三'), 'Wed');
assert.equal(normalizeDay('Thursday'), 'Thu');
assert.equal(normalizeDay('礼拜三'), undefined);
assert.equal(normalizeTime('8:5'), undefined);
assert.equal(normalizeTime('08:05:00'), '08:05');
assert.equal(normalizeDate('2026/1/2'), '2026-01-02');

// A file without a title column is refused, not silently empty.
assert.equal(parseTimetable('星期,开始\n周一,08:00').errors.length, 1);
assert.deepEqual(parseTable(''), []);

console.log('timetable-csv: ok');
