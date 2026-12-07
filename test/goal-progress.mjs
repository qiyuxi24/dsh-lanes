import assert from 'node:assert/strict';
import { goalProgress } from '../lib/goal-progress.js';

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

assert.deepEqual(goalProgress([], goals).map((row) => row.total), [0, 0, 0]);
assert.deepEqual(goalProgress(tasks, []), []);

console.log('goal-progress: ok');
