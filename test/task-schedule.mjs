import assert from 'node:assert/strict';

import { formatRuleLine, parseRuleLine } from '../lib/primitives/schedule-parse.js';
import { hasRules, renderRules, rulesOf } from '../lib/domain/task-schedule.js';

// A task's time rules live in a `## Schedule` body section, one rule per line.
// The core model is wide: a task with no such section is still a normal task.
const body = [
  '# 高等数学',
  '',
  '## Goal',
  '把课跟完。',
  '',
  '## Schedule',
  '- Mon,Wed 08:30-10:10 | 教西A101 | 1-16',
  '- Fri 14:00-15:40 | 教西B203 | even:2-16',
  '- 2026-12-16 10:30-12:30 | 教西B1-203',
  '',
  '## Progress',
  '- 2026-12-10 已上到第 14 周',
].join('\n');

const rules = rulesOf(body);
assert.equal(rules.length, 3, 'three schedule lines must parse into three rules');

// Weekly rule with a place and a week range.
assert.equal(rules[0].when.kind, 'weekly');
assert.deepEqual(rules[0].when.days, [0, 2], 'Mon,Wed must be Monday(0) and Wednesday(2)');
assert.equal(rules[0].when.start, '08:30');
assert.equal(rules[0].when.end, '10:10');
assert.equal(rules[0].place, '教西A101');
assert.deepEqual(rules[0].weeks, { parity: 'all', weeks: Array.from({ length: 16 }, (_, i) => i + 1) });

// Even-week rule.
assert.equal(rules[1].weeks.parity, 'even');
assert.equal(rules[1].place, '教西B203');

// One-off dated rule: a date, not a weekly slot; no `weeks`.
assert.equal(rules[2].when.kind, 'date');
assert.equal(rules[2].when.date, '2026-12-16');
assert.equal(rules[2].when.start, '10:30');
assert.equal(rules[2].weeks, undefined);
assert.equal(rules[2].place, '教西B1-203');

// Round-trip: the rendered lines parse back to the same rules.
const rendered = renderRules(rules);
const reparsed = rulesOf(`## Schedule\n${rendered}\n`);
assert.deepEqual(reparsed, rules, 'renderRules -> rulesOf must round-trip');

// The Chinese section heading is the same section through the alias table.
assert.equal(rulesOf('## 时间\n- Tue 10:00-11:40\n').length, 1);

// No section and an empty section both mean "no rules", not an error.
assert.equal(hasRules('# plain task\n\n## Goal\nfinish\n'), false);
assert.equal(hasRules('## Schedule\n\n## Goal\n'), false);

// A malformed line is ignored rather than invented; a date line with a stray
// `weeks` column is rejected instead of silently dropping the field.
assert.equal(parseRuleLine('- not a time'), undefined);
assert.equal(parseRuleLine('- 2026-12-16 10:30-12:30 | room | 1-16'), undefined);
assert.equal(formatRuleLine(rules[0]), 'Mon,Wed 08:30-10:10 | 教西A101 | 1-16');

console.log('task-schedule: ok');
