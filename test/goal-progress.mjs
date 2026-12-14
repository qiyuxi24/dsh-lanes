import assert from 'node:assert/strict';
import { goalProgress } from '../lib/domain/goal-progress.js';

// Goal progress is a read-only rollup of the tasks linked to each weighted goal:
// review counts as done (work finished, awaiting sign-off), as does archived.
const goals = [
  { id: 'g-career', title: 'Land an internship', weight: 90 },
  { id: 'g-study', title: 'Pass the exams', weight: 70 },
  { id: 'g-idle', title: 'Unlinked goal', weight: 10 },
];
const tasks = [
  { slug: 'a', status: 'review', goals: ['g-career'] },
  { slug: 'b', status: 'todo', goals: ['g-career', 'g-study'] },
  { slug: 'c', status: 'archived', goals: ['g-study'] },
  { slug: 'd', status: 'doing', goals: ['g-study'] },
  { slug: 'e', status: 'todo', goals: [] },
];

const rows = goalProgress(tasks, goals);
assert.equal(rows.length, 3);
const career = rows.find((row) => row.id === 'g-career');
assert.equal(career.total, 2);
assert.equal(career.done, 1);
assert.equal(career.ratio, 0.5);
const study = rows.find((row) => row.id === 'g-study');
assert.equal(study.total, 3);
assert.equal(study.done, 1);
assert.equal(study.ratio, 0.333, 'one of three is rounded to three decimals');
const idle = rows.find((row) => row.id === 'g-idle');
assert.equal(idle.total, 0);
assert.equal(idle.ratio, 0, 'a goal with no tasks is 0%, not NaN');
assert.equal(idle.weight, 10);
// A goal with no target carries none, and "met" means everything done.
assert.equal(idle.target, null);
assert.equal(career.met, false);
assert.equal(idle.met, false);

assert.deepEqual(goalProgress([], goals).map((row) => row.total), [0, 0, 0]);
assert.deepEqual(goalProgress(tasks, []), []);

// SMART goal level: metric + target derive "met", and an ISO horizon drives
// daysLeft / overdue. The clock is pinned so the case is deterministic.
const smartGoals = [
  { id: 'g-a', title: 'A', weight: 60, metric: '% 投递完成', target: 80, horizon: '2026-12-31' },
  { id: 'g-b', title: 'B', weight: 40, target: 50 },
  { id: 'g-c', title: 'C', weight: 30, target: 100, horizon: '2026-01-01' },
];
const smartTasks = [
  { slug: 'x', status: 'review', goals: ['g-a'] },
  { slug: 'y', status: 'todo', goals: ['g-a'] },
  { slug: 'z', status: 'archived', goals: ['g-b'] },
  { slug: 'w', status: 'todo', goals: ['g-b'] },
  { slug: 'v', status: 'todo', goals: ['g-c'] },
];
const today = new Date(2026, 5, 1); // 2026-06-01
const sr = goalProgress(smartTasks, smartGoals, { today });
const ga = sr.find((r) => r.id === 'g-a');
assert.equal(ga.percent, 50, '1 of 2 done is 50%');
assert.equal(ga.target, 80);
assert.equal(ga.metric, '% 投递完成');
assert.equal(ga.met, false, '50% does not reach an 80% target');
assert.equal(ga.overdue, false, 'the horizon is still in the future');
assert.ok(ga.daysLeft > 0, 'a future ISO horizon gives positive daysLeft');
const gb = sr.find((r) => r.id === 'g-b');
assert.equal(gb.percent, 50);
assert.equal(gb.met, true, '50% reaches a 50% target');
assert.equal(gb.daysLeft, null, 'a non-date horizon has no daysLeft');
const gc = sr.find((r) => r.id === 'g-c');
assert.equal(gc.met, false);
assert.equal(gc.overdue, true, 'a past horizon with unmet target is overdue');

console.log('goal-progress: ok');
