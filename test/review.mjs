import assert from 'node:assert/strict';
import { buildReview, shiftDay, dayKey } from '../lib/domain/review.js';

// The periodic review is a pure aggregator over the ledger's own records: active
// task metas, archived delivery rows and log entries, counted into a trailing
// window. It writes no prose — the agent turns these numbers into a report.

const now = '2026-12-07'; // days=7 => window 2026-12-01 .. 2026-12-07

const tasks = [
  { meta: { slug: 't1', title: 'Overdue one', status: 'doing', line: 'graded', goals: ['g1'], deadline: '2026-12-05', updated: '2026-12-01' } },
  { meta: { slug: 't2', title: 'Due soon', status: 'todo', line: 'main', goals: ['g2'], deadline: '2026-12-09', updated: '2026-11-20' } },
  { meta: { slug: 't3', title: 'Blocked', status: 'blocked', line: 'graded', deadline: '', updated: '2026-12-02' } },
  { meta: { slug: 't4', title: 'Stalled', status: 'doing', line: 'graded', updated: '2026-11-25' } },
  { meta: { slug: 't5', title: 'In review', status: 'review', line: 'main', updated: '2026-12-01' } },
];

const archived = [
  { slug: 'a1', title: 'Done in window', outcome: 'completed', line: 'graded', goals: ['g1'], completedOn: '2026-12-03', archived: '2026-12-03' },
  { slug: 'a2', title: 'Done earlier', outcome: 'completed', line: 'main', goals: [], completedOn: '2026-11-20', archived: '2026-11-20' },
  { slug: 'a3', title: 'Dropped in window', outcome: 'dropped', line: 'creative', completedOn: '2026-12-04', archived: '2026-12-04' },
];

const log = [
  { time: '2026-12-02 09:00:00', text: 'todo_add new1 [todo] — first' },
  { time: '2026-12-02 10:00:00', text: 'todo_add new1 [todo] — duplicate line' },
  { time: '2026-12-03 11:00:00', text: 'todo_status new1 → doing' },
  { time: '2026-11-15 08:00:00', text: 'todo_add old1 [todo] — before window' },
];

const goals = [
  { id: 'g1', title: 'Goal one', weight: 50 },
  { id: 'g2', title: 'Goal two', weight: 20 },
];

const r = buildReview({ tasks, archived, log, goals, now, days: 7 });

assert.deepEqual(r.window, { from: '2026-12-01', to: '2026-12-07', days: 7 });
assert.equal(r.summary.completed, 1, 'only a1 completed inside the window');
assert.equal(r.summary.dropped, 1, 'a3 dropped inside the window');
assert.equal(r.summary.created, 1, 'created de-duplicates repeated todo_add lines per slug');
assert.equal(r.summary.active, 5, 'every active task file counts');
assert.equal(r.summary.doing, 2);
assert.equal(r.summary.blocked, 1);
assert.equal(r.summary.overdue, 1, 't1 is overdue; t2 is not');
assert.equal(r.summary.dueSoon, 1, 't2 falls in the next 7 days');
assert.equal(r.summary.stalled, 1, 't4 is doing and untouched >= 7 days');
assert.equal(r.summary.logEntries, 3, 'the pre-window log line is excluded');

assert.deepEqual(r.completed.map((c) => c.slug), ['a1']);
assert.deepEqual(r.dropped.map((c) => c.slug), ['a3']);
assert.deepEqual(r.created, [{ slug: 'new1', date: '2026-12-02' }]);
assert.deepEqual(r.overdue.map((t) => t.slug), ['t1']);
assert.deepEqual(r.dueSoon.map((t) => t.slug), ['t2']);
assert.deepEqual(r.stalled.map((t) => t.slug), ['t4']);

assert.equal(r.byDay.length, 7, 'one row per day in the window');
assert.deepEqual(r.byDay[0], { date: '2026-12-01', completed: 0, dropped: 0, created: 0 });
assert.deepEqual(r.byDay[2], { date: '2026-12-03', completed: 1, dropped: 0, created: 0 });
assert.deepEqual(r.byDay[3], { date: '2026-12-04', completed: 0, dropped: 1, created: 0 });
assert.deepEqual(r.byDay[1], { date: '2026-12-02', completed: 0, dropped: 0, created: 1 });

assert.deepEqual(r.byLane.graded, { completed: 1, active: 3 }, 'A: a1 completed, t1/t3/t4 open');
assert.deepEqual(r.byLane.main, { completed: 0, active: 2 });
assert.deepEqual(r.byLane.creative, { completed: 0, active: 0 });

const g1 = r.byGoal.find((g) => g.id === 'g1');
assert.deepEqual([g1.completed, g1.active, g1.weight], [1, 1, 50]);

assert.deepEqual(r.activity, [
  { action: 'todo_add', count: 2 },
  { action: 'todo_status', count: 1 },
]);

// A wider window pulls in the earlier completion, and shiftDay/dayKey round-trip.
const wide = buildReview({ tasks: [], archived, log, goals: [], now, days: 30 });
assert.equal(wide.window.from, '2026-11-08');
assert.equal(wide.summary.completed, 2, 'the November completion enters a 30-day window');
assert.equal(shiftDay('2026-12-01', -1), '2026-11-30');
assert.equal(shiftDay('2026-02-28', 1), '2026-03-01');
assert.equal(dayKey('2026-12-03 08:10:00'), '2026-12-03');

// Empty inputs stay total: zeroed summary, a full byDay row set, no NaN.
const empty = buildReview({ now, days: 3 });
assert.equal(empty.summary.completed, 0);
assert.equal(empty.byDay.length, 3);
assert.equal(empty.activity.length, 0);

console.log('review: ok');
