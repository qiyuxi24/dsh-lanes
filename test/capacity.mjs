import assert from 'node:assert/strict';
import { capacityPlan } from '../lib/domain/capacity.js';

// Capacity compares the remaining effort of work due inside the window with the
// focus hours available, so the panel can warn before a week is over-booked.
const tasks = [
  { slug: 'a', status: 'todo', daysLeft: 1, dueDate: '2026-12-02', effortRemaining: 3 },
  { slug: 'b', status: 'doing', daysLeft: 3, dueDate: '2026-12-04', effortRemaining: 6 },
  { slug: 'c', status: 'todo', daysLeft: 6, dueDate: '2026-12-07', effortHuman: 4 },
  { slug: 'later', status: 'todo', daysLeft: 20, dueDate: '2026-12-21', effortRemaining: 99 },
  { slug: 'done', status: 'review', daysLeft: 1, dueDate: '2026-12-02', effortRemaining: 99 },
  { slug: 'undated', status: 'todo', effortRemaining: 99 },
];

const plan = capacityPlan(tasks, { focusHoursPerDay: 2, days: 7 });
assert.equal(plan.available, 14, '2 focus hours × 7 days');
assert.equal(plan.count, 3, 'only open, dated-in-window tasks count');
assert.equal(plan.load, 13, '3 + 6 + 4');
assert.equal(plan.overload, false);
assert.equal(plan.remaining, 1);
assert.equal(plan.ratio, 0.93, '13 / 14 rounded to two decimals');
assert.equal(plan.byDay['2026-12-02'], 3);
assert.equal(plan.byDay['2026-12-07'], 4);

const tight = capacityPlan(tasks, { focusHoursPerDay: 1, days: 7 });
assert.equal(tight.available, 7);
assert.equal(tight.overload, true, '13 hours of work does not fit in 7');
assert.equal(tight.overBy, 6);

// An unestimated task still occupies a nominal hour.
const nominal = capacityPlan([{ slug: 'x', status: 'todo', daysLeft: 0, dueDate: '2026-12-01' }], { focusHoursPerDay: 8, days: 7 });
assert.equal(nominal.load, 1);

// No tasks / no window still returns a coherent shape.
const empty = capacityPlan([], {});
assert.equal(empty.load, 0);
assert.equal(empty.overload, false);
assert.equal(empty.ratio, 0);

console.log('capacity: ok');
