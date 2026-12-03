import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readValues, writeValues } from '../lib/values.js';
import { dependencyCounts, importanceOf } from '../lib/importance.js';
import { cmdAdd, cmdEdit, layout, readTask } from '../lib/store.js';
import { readProjection } from '../lib/projection.js';

const fixture = mkdtempSync(join(tmpdir(), 'rails-values-'));
try {
  const L = layout(fixture);

  // The goal table is the owner's policy: it must reject obvious mistakes
  // instead of quietly writing a broken judge.
  for (const bad of [
    [{ id: 'Bad Id', title: 'x', weight: 50 }],
    [{ id: 'ok', title: '', weight: 50 }],
    [{ id: 'ok', title: 'x', weight: 101 }],
    [{ id: 'ok', title: 'a', weight: 50 }, { id: 'ok', title: 'b', weight: 10 }],
  ]) {
    assert.throws(() => writeValues(L, bad));
  }

  const goals = writeValues(L, [
    { id: 'g-career', title: '拿到想做的工作', weight: 95, horizon: '6 months' },
    { id: 'g-degree', title: '顺利毕业', weight: 90, horizon: '2 years' },
    { id: 'g-craft', title: '做出满意的工具', weight: 45, horizon: 'ongoing' },
  ]);
  assert.equal(goals.length, 3);
  const reread = readValues(L);
  assert.equal(reread.exists, true);
  assert.equal(reread.goals[0].id, 'g-career');
  assert.equal(reread.goals[0].weight, 95);
  assert.equal(reread.goals[2].horizon, 'ongoing');

  // Importance is a deterministic policy, not a model opinion.
  const table = reread.goals;
  const unlinked = importanceOf({ goals: table, taskGoals: [], line: 'A' });
  assert.equal(unlinked.score, 20, 'an unlinked task is unimportant even on a high rail');

  const low = importanceOf({ goals: table, taskGoals: ['g-craft'] });
  const high = importanceOf({ goals: table, taskGoals: ['g-career'] });
  const both = importanceOf({ goals: table, taskGoals: ['g-craft', 'g-career'] });
  assert.equal(low.score, Math.round(45 * 0.85 * 10) / 10);
  assert.equal(high.score, Math.round(95 * 0.85 * 10) / 10);
  assert.equal(both.score, high.score, 'the highest linked goal wins; linking more does not dilute');

  const fallback = importanceOf({ goals: [], line: 'A' });
  assert.equal(fallback.model, 'rail-fallback');
  assert.equal(fallback.score, 80, 'no values.md keeps the old rail behaviour');

  const leveraged = importanceOf({ goals: table, taskGoals: ['g-career'], dependents: 4 });
  assert.ok(leveraged.score > high.score + 10, 'a blocker that unblocks four tasks gains leverage');
  assert.equal(leveraged.score, importanceOf({ goals: table, taskGoals: ['g-career'], dependents: 4 }).score, 'same inputs, same score');

  // Goal tags round-trip through the tools; unknown ids are rejected.
  cmdAdd(L, { slug: 'base-task', title: '基础任务', line: 'C', goals: ['g-craft'] });
  assert.deepEqual(readTask(L, 'base-task').meta.goals, ['g-craft']);
  assert.throws(() => cmdAdd(L, { slug: 'typo-task', title: 'typo', goals: ['g-carear'] }), /unknown goal/);
  cmdEdit(L, { slug: 'base-task', goals: null });
  assert.equal(readTask(L, 'base-task').meta.goals, undefined, 'null clears the links');

  // The projection derives importance from the goal table, not from the model.
  cmdAdd(L, { slug: 'goal-task', title: '求职的主线任务', line: 'B', goals: ['g-career'] });
  cmdAdd(L, { slug: 'waiter', title: '等它的任务', status: 'blocked', depends_on: ['goal-task'], blocker_cause: 'dependency' });
  const projection = readProjection(fixture);
  assert.equal(projection.values.exists, true);
  assert.equal(projection.values.goals.length, 3);
  const goalTask = projection.tasks.find((t) => t.slug === 'goal-task');
  const plain = projection.tasks.find((t) => t.slug === 'base-task');
  assert.equal(goalTask.importanceAuto, Math.round((95 * 0.85 + 5.9) * 10) / 10);
  assert.match(goalTask.importanceWhy, /g-career 95/);
  assert.ok(plain.importanceAuto < 30, 'an unlinked task stays below the important half');
  const again = readProjection(fixture);
  assert.equal(again.tasks.find((t) => t.slug === 'goal-task').importanceAuto, goalTask.importanceAuto, 'importance must not drift between reads');

  const counts = dependencyCounts([
    { slug: 'a', dependsOn: ['b'] },
    { slug: 'b', dependsOn: ['c'] },
    { slug: 'c' },
  ]);
  assert.equal(counts.c, 2, 'a chain counts transitively');
  assert.equal(counts.b, 1);

  console.log('values: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
