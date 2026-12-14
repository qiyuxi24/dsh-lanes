import assert from 'node:assert/strict';
import {
  PRIORITIES,
  dueDateOf,
  dueTimeOf,
  daysUntil,
  localDay,
  localStamp,
  parseDeadline,
  priorityFor,
  weekNumber,
} from '../lib/primitives/dates.js';

// The pure date layer is the single source for deadline math, so pin its shape.

// parseDeadline accepts a day or a day+minute and rejects impossible dates.
assert.equal(parseDeadline('2026-12-20').text, '2026-12-20');
assert.equal(parseDeadline('2026-12-20 09:30').text, '2026-12-20 09:30');
assert.equal(parseDeadline('2026-02-30'), undefined, 'an impossible date must be rejected');
assert.equal(parseDeadline('2026-12-20 24:00'), undefined, 'an hour past 23 must be rejected');
assert.equal(dueDateOf({ deadline: '2026-12-20 09:30' }), '2026-12-20');
assert.equal(dueTimeOf({ deadline: '2026-12-20 09:30' }), '09:30');
assert.equal(dueTimeOf({ deadline: '2026-12-20' }), undefined);

// Priority ladder: overdue P0, within 2 days P1, within 7 P2, undated P3,
// and a human override wins.
const today = new Date();
const dayKey = (offset) => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
assert.equal(priorityFor({ deadline: dayKey(-1) }).priority, 'P0');
assert.equal(priorityFor({ deadline: dayKey(1) }).priority, 'P1');
assert.equal(priorityFor({ deadline: dayKey(5) }).priority, 'P2');
assert.equal(priorityFor({}).priority, 'P3');
assert.deepEqual(priorityFor({ deadline: dayKey(1), priority: 'P4', prioritySource: 'human' }), { priority: 'P4', source: 'human' });
assert.deepEqual(PRIORITIES, ['P0', 'P1', 'P2', 'P3', 'P4']);
assert.equal(daysUntil({ deadline: dayKey(3) }), 3);

// localDay / localStamp are wall-clock, never UTC (a 16:00+ UTC+8 log would slip a day).
const sample = new Date(2026, 0, 2, 3, 4, 5);
assert.equal(localDay(sample), '2026-01-02');
assert.equal(localStamp(sample), '2026-01-02 03:04:05');

// weekNumber is DST-proof: whole weeks on the UTC calendar, so a spring-forward
// term does not stall a week behind. 2026-03-29 is a DST boundary in Europe.
assert.equal(weekNumber('2026-03-02', '2026-03-02'), 1);
assert.equal(weekNumber('2026-03-02', '2026-03-09'), 2);
assert.equal(weekNumber('2026-03-02', '2026-03-23'), 4);
assert.equal(weekNumber('2026-03-02', '2026-03-30'), 5, 'the week after the DST shift must advance');
assert.equal(weekNumber('2026-03-02', new Date(2026, 3, 6)), 6);

console.log('dates: ok');
