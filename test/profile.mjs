import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readProfile, writeProfile } from '../lib/domain/profile.js';
import { dependencyCounts, importanceOf } from '../lib/domain/importance.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { snapshot } from '../lib/state/snapshot.js';
import { readTask } from '../lib/primitives/task-io.js';
import { cmdAdd } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';
import { readProjection } from '../lib/state/projection.js';
import { profileBody, saveProfileBody } from '../lib/adapters/routes/profile.js';

const fixture = mkdtempSync(join(tmpdir(), 'lanes-profile-'));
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
    assert.throws(() => writeProfile(L, { goals: bad }));
  }

  writeProfile(L, {
    about: '一个用项目而不是书学习的人。',
    goals: [
      { id: 'g-career', title: '拿到想做的工作', weight: 95, horizon: '6 months' },
      { id: 'g-degree', title: '顺利毕业', weight: 90, horizon: '2 years' },
      { id: 'g-craft', title: '做出满意的工具', weight: 45, horizon: 'ongoing' },
    ],
    creed: ['把一件事做深，不加第 5 件', '给取舍，不给清单'],
  });
  const reread = readProfile(L);
  assert.equal(reread.exists, true);
  assert.match(reread.about, /项目/);
  assert.equal(reread.goals[0].id, 'g-career');
  assert.equal(reread.goals[0].weight, 95);
  assert.equal(reread.creed.length, 2);
  assert.equal(reread.creed[1], '给取舍，不给清单');

  // Writing one section preserves the others.
  writeProfile(L, { creed: ['只做减法'] });
  const after = readProfile(L);
  assert.equal(after.goals.length, 3, 'goals survive a creed-only write');
  assert.equal(after.about, reread.about, 'about survives a creed-only write');
  assert.deepEqual(after.creed, ['只做减法']);

  // Behaviour switches: on by default, written one at a time, validated, and
  // read by the Host at prompt time (so `alarm:false` must silence the board).
  assert.deepEqual(
    after.behavior,
    { injectPrompt: true, includeSnapshot: true, deadlineAlarm: true, alarmDays: 7, maxSnapshotChars: 4000 },
    'a profile without a Behavior section must fall back to all-on defaults',
  );
  const toggled = writeProfile(L, { behavior: { deadlineAlarm: false } });
  assert.equal(toggled.behavior.deadlineAlarm, false);
  assert.equal(readProfile(L).behavior.injectPrompt, true, 'untouched switches keep their value');
  assert.throws(() => writeProfile(L, { behavior: { maxSnapshotChars: 10 } }), /within 200–20000/);

  // Colour overrides live in the same profile, validated against the known role
  // table, replaced wholesale, and carried to the projection so the panel paints
  // from them. Unknown roles and CSS injection are rejected.
  const painted = writeProfile(L, { colors: { 'lane.graded': '#ff0000', 'quadrant.q1': 'var(--dsw-alias-state-done-primary)' } });
  assert.equal(painted.colors['lane.graded'], '#ff0000');
  assert.equal(readProfile(L).colors['quadrant.q1'], 'var(--dsw-alias-state-done-primary)');
  assert.throws(() => writeProfile(L, { colors: { 'lane.Z': '#fff' } }), /unknown color role/);
  assert.throws(() => writeProfile(L, { colors: { 'lane.graded': 'red;}' } }), /invalid color/);
  writeProfile(L, { colors: { 'lane.main': '#00ff00' } });
  assert.deepEqual(readProfile(L).colors, { 'lane.main': '#00ff00' }, 'colours replace wholesale, so a dropped key clears');

  const soon = new Date();
  soon.setDate(soon.getDate() + 2);
  const soonKey = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
  cmdAdd(L, { slug: 'due-soon', title: '临近截止', line: 'main', deadline: soonKey });
  assert.match(snapshot(L, {}), /Deadline board/, 'the deadline board is on by default');
  assert.doesNotMatch(snapshot(L, { alarm: false }), /Deadline board/, 'alarm:false must drop the deadline board');
  assert.doesNotMatch(snapshot(L, { alarmDays: 1 }), /Deadline board/, 'a one-day window must not reach a task two days out');
  assert.match(snapshot(L, { alarmDays: 3 }), /Deadline board/, 'widening the window brings the task back');

  // Importance is a deterministic policy, not a model opinion.
  const table = after.goals;
  const unlinked = importanceOf({ goals: table, taskGoals: [], line: 'graded' });
  assert.equal(unlinked.score, 20, 'an unlinked task is unimportant even on a high lane');
  const low = importanceOf({ goals: table, taskGoals: ['g-craft'] });
  const high = importanceOf({ goals: table, taskGoals: ['g-career'] });
  const both = importanceOf({ goals: table, taskGoals: ['g-craft', 'g-career'] });
  assert.equal(low.score, Math.round(45 * 0.85 * 10) / 10);
  assert.equal(high.score, Math.round(95 * 0.85 * 10) / 10);
  assert.equal(both.score, high.score, 'the highest linked goal wins; linking more does not dilute');
  const fallback = importanceOf({ goals: [], line: 'graded' });
  assert.equal(fallback.model, 'lane-fallback');
  assert.equal(fallback.score, 80, 'no profile keeps the old lane behaviour');
  const leveraged = importanceOf({ goals: table, taskGoals: ['g-career'], dependents: 4 });
  assert.ok(leveraged.score > high.score + 10, 'a blocker that unblocks four tasks gains leverage');
  assert.equal(leveraged.score, importanceOf({ goals: table, taskGoals: ['g-career'], dependents: 4 }).score, 'same inputs, same score');

  // Goal tags round-trip through the tools; unknown ids are rejected.
  cmdAdd(L, { slug: 'base-task', title: '基础任务', line: 'creative', goals: ['g-craft'] });
  assert.deepEqual(readTask(L, 'base-task').meta.goals, ['g-craft']);
  assert.throws(() => cmdAdd(L, { slug: 'typo-task', title: 'typo', goals: ['g-carear'] }), /unknown goal/);
  cmdEdit(L, { slug: 'base-task', goals: null });
  assert.equal(readTask(L, 'base-task').meta.goals, undefined, 'null clears the links');

  cmdAdd(L, { slug: 'goal-task', title: '求职的主线任务', line: 'main', goals: ['g-career'] });
  cmdAdd(L, { slug: 'waiter', title: '等它的任务', status: 'blocked', depends_on: ['goal-task'], blocker_cause: 'dependency' });
  const projection = readProjection(fixture);
  assert.equal(projection.profile.exists, true);
  assert.equal(projection.profile.goals.length, 3);
  assert.equal(projection.profile.creed.length, 1);
  assert.deepEqual(projection.colors, { 'lane.main': '#00ff00' }, 'colour overrides reach the projection');
  const goalTask = projection.tasks.find((t) => t.slug === 'goal-task');
  const plain = projection.tasks.find((t) => t.slug === 'base-task');
  assert.equal(goalTask.importanceAuto, Math.round((95 * 0.85 + 5.9) * 10) / 10);
  assert.match(goalTask.importanceWhy, /g-career 95/);
  assert.ok(plain.importanceAuto < 30, 'an unlinked task stays below the important half');
  const again = readProjection(fixture);
  assert.equal(again.tasks.find((t) => t.slug === 'goal-task').importanceAuto, goalTask.importanceAuto, 'importance must not drift between reads');

  // The panel route reads and writes the same file, with validation.
  const read = profileBody(fixture);
  assert.equal(read.ok, true);
  assert.equal(read.goals.length, 3);
  assert.deepEqual(read.colors, { 'lane.main': '#00ff00' }, 'the profile route publishes colour overrides');
  // The panel offers a reset from these, so the Host must publish the built-in
  // table rather than letting the browser keep its own copy — and the validator's
  // ranges travel with it, so an input's min/max cannot drift from the parser.
  assert.equal(read.defaults.scoring.urgencyA, 2.2, 'the profile route must publish the default coefficients');
  assert.equal(read.defaults.scoring.focusHoursPerDay, 8);
  assert.equal(read.defaults.behavior.alarmDays, 7, 'the behaviour defaults are published too');
  assert.deepEqual(read.defaults.behaviorRanges.alarmDays, [0, 30]);
  assert.deepEqual(read.defaults.scoringRanges.urgentAt, [0, 100]);
  assert.equal(typeof read.root, 'string', 'the profile route must report the ledger root the settings page shows');
  const saved = saveProfileBody(fixture, { about: '新的简介', goals: table, creed: ['新信条'] });
  assert.equal(saved.ok, true);
  assert.equal(readProfile(L).about, '新的简介');
  const rejected = saveProfileBody(fixture, { goals: [{ id: 'bad id', title: 'x', weight: 50 }] });
  assert.equal(rejected.ok, false);
  assert.match(rejected.message, /invalid goal id/);

  const counts = dependencyCounts([
    { slug: 'a', dependsOn: ['b'] },
    { slug: 'b', dependsOn: ['c'] },
    { slug: 'c' },
  ]);
  assert.equal(counts.c, 2, 'a chain counts transitively');
  assert.equal(counts.b, 1);

  // Scoring policy lives in the profile too: changing a coefficient is an edit,
  // not a code change, and the projection picks it up.
  const tuned = writeProfile(L, { scoring: { goalFactor: 0.5, leverageMax: 10, unlinked: 10 } });
  assert.equal(tuned.scoring.goalFactor, 0.5);
  assert.equal(readProfile(L).scoring.leverageMax, 10);
  const tunedScore = importanceOf({ goals: table, taskGoals: ['g-career'], scoring: readProfile(L).scoring });
  assert.equal(tunedScore.score, Math.round(95 * 0.5 * 10) / 10, 'goalFactor must be configurable');
  assert.throws(() => writeProfile(L, { scoring: { goalFactor: 2 } }), /within 0–1/);
  const tunedProjection = readProjection(fixture);
  assert.equal(tunedProjection.scoring.goalFactor, 0.5);
  assert.equal(tunedProjection.scoring.importantAt, 50, 'missing scoring keys fall back to the default split');

  // SMART goal columns: metric + target round-trip through the file and the
  // tool, a bad target is refused, and an older four-column profile (written
  // before these columns existed) still parses with metric '' and target null.
  writeProfile(L, {
    goals: [
      { id: 'g-career', title: '拿到想做的工作', weight: 95, horizon: '2027-06-30', metric: '% 投递完成', target: 80 },
      { id: 'g-degree', title: '顺利毕业', weight: 90, horizon: '2028-06-30' },
    ],
  });
  const smart = readProfile(L).goals;
  assert.equal(smart[0].metric, '% 投递完成');
  assert.equal(smart[0].target, 80);
  assert.equal(smart[1].metric, '');
  assert.equal(smart[1].target, null, 'a goal without a target reads null, not 0');
  assert.throws(
    () => writeProfile(L, { goals: [{ id: 'g-x', title: 'x', weight: 10, target: 150 }] }),
    /target must be 0–100/,
  );
  writeFileSync(
    join(L.base, 'profile.md'),
    '# Profile\n\n## Goals\n\n| id | goal | weight | horizon |\n| --- | --- | --- | --- |\n| g-old | legacy goal | 50 | 6 months |\n',
  );
  const legacy = readProfile(L).goals;
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].id, 'g-old');
  assert.equal(legacy[0].metric, '', 'an old four-column row has no metric');
  assert.equal(legacy[0].target, null, 'an old four-column row has no target');

  console.log('profile: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
