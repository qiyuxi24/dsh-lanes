import assert from 'node:assert/strict';
import { focusRank } from '../lib/domain/focus.js';

// Focus ranking turns the projection's derived urgency/importance into a short
// "do this next" list, dividing by remaining effort so quick high-value work
// rises. It is pure over the task objects and ignores closed work.
const tasks = [
  { slug: 'big', status: 'todo', urgencyAuto: 80, importanceAuto: 80, effortRemaining: 8, daysLeft: 3 },
  { slug: 'quick-win', status: 'doing', urgencyAuto: 70, importanceAuto: 70, effortRemaining: 0.5, daysLeft: 2 },
  { slug: 'low', status: 'todo', urgencyAuto: 20, importanceAuto: 20, effortRemaining: 1, daysLeft: 5 },
  { slug: 'done', status: 'review', urgencyAuto: 99, importanceAuto: 99, effortRemaining: 0.1 },
  { slug: 'blocked', status: 'blocked', urgencyAuto: 99, importanceAuto: 99, effortRemaining: 0.1 },
  { slug: 'hidden', status: 'todo', matrixHidden: true, urgencyAuto: 99, importanceAuto: 99, effortRemaining: 0.1 },
  { slug: 'manual-only', status: 'todo', urgency: 60, importance: 60, effortHuman: 2, daysLeft: 1 },
];

const top = focusRank(tasks);
assert.equal(top.length, 3, 'the default list is three items');
assert.deepEqual(top.map((t) => t.slug), ['quick-win', 'manual-only', 'big'], 'ranked by value per effort, closed/hidden excluded');
assert.equal(top[0].focusScore, 9800, 'quick-win: 70*70/0.5');
assert.equal(top[1].focusScore, 1800, 'manual-only falls back to manual scores: 60*60/2');
assert.equal(top[2].focusScore, 800, 'big: 80*80/8');

// Ties break by the nearer deadline.
const tie = focusRank([
  { slug: 'later', status: 'todo', urgencyAuto: 50, importanceAuto: 50, effortRemaining: 1, daysLeft: 9 },
  { slug: 'sooner', status: 'todo', urgencyAuto: 50, importanceAuto: 50, effortRemaining: 1, daysLeft: 1 },
], { limit: 2 });
assert.deepEqual(tie.map((t) => t.slug), ['sooner', 'later']);

// A zero limit yields nothing; a non-open list yields nothing.
assert.deepEqual(focusRank(tasks, { limit: 0 }), []);
assert.deepEqual(focusRank([{ slug: 'x', status: 'review' }]), []);
assert.deepEqual(focusRank(null), []);

console.log('focus: ok');
