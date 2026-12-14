import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { focusHoursUntil, urgencyOf } from '../lib/domain/urgency.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { readTask } from '../lib/primitives/task-io.js';
import { cmdAdd } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';
import { readProjection } from '../lib/state/projection.js';

// Urgency is derived, not stored: focus hours left against the two effort
// estimates, blended by a smooth sigmoid. These checks pin the shape of that
// curve and the persistence of the inputs.
const now = new Date('2026-12-03T09:00:00');
const at = (deadline, effortHuman, effortAi, aiDoable = true) =>
  urgencyOf({ deadline, effortHuman, effortAi, aiDoable, now });

const far = at('2026-12-20', 20, 2);
const near = at('2026-12-04', 20, 2);
const walled = at('2026-12-03', 60, 50);
const overdue = at('2026-12-01', 20, 2);

assert.ok(far && near && walled && overdue);
assert.ok(far.score < 25, `a task due in over two weeks should not be urgent, got ${far.score}`);
assert.ok(near.score > far.score + 10, 'closing the deadline must raise urgency');
assert.ok(walled.score > 90, `time below even the AI effort is the top band, got ${walled.score}`);
assert.equal(overdue.score, 100);
assert.equal(overdue.overdue, true);

// A task an agent cannot do has no AI shortcut: urgency must be higher than the
// same numbers with the shortcut available.
const withAi = at('2026-12-08', 40, 2, true);
const withoutAi = at('2026-12-08', 40, 2, false);
assert.ok(withoutAi.score > withAi.score + 15, 'aiDoable=false must not get the AI discount');

// Not enough information: no deadline or no human effort means "derive nothing".
assert.equal(urgencyOf({ effortHuman: 10 }), undefined);
assert.equal(urgencyOf({ deadline: '2026-12-10' }), undefined);
assert.ok(focusHoursUntil('2026-12-04', now) > 0);
assert.ok(focusHoursUntil('2026-12-01', now) < 0, 'a past deadline yields negative remaining time');

const fixture = mkdtempSync(join(tmpdir(), 'lanes-urgency-'));
try {
  const L = layout(fixture);
  cmdAdd(L, {
    slug: 'agent-loop',
    title: 'Agent loop 大作业',
    line: 'main',
    deadline: '2026-12-04',
    effortHuman: 60,
    effortAi: 6,
  });
  const task = readTask(L, 'agent-loop');
  assert.equal(Number(task.meta.effortHuman), 60);
  assert.equal(Number(task.meta.effortAi), 6);
  assert.equal(task.meta.aiDoable, undefined, 'an unset aiDoable stays absent');

  const projected = readProjection(fixture, { now }).tasks.find((row) => row.slug === 'agent-loop');
  assert.equal(projected.effortHuman, 60);
  assert.equal(typeof projected.urgencyAuto, 'number', 'the projection must derive urgency from the estimates');
  assert.ok(projected.urgencyAuto > 20 && projected.urgencyAuto < 100);

  cmdEdit(L, { slug: 'agent-loop', effortHuman: 30, aiDoable: false });
  const edited = readTask(L, 'agent-loop');
  assert.equal(Number(edited.meta.effortHuman), 30);
  assert.equal(String(edited.meta.aiDoable), 'false');
  const noAi = readProjection(fixture, { now }).tasks.find((row) => row.slug === 'agent-loop');
  assert.ok(noAi.urgencyAuto > projected.urgencyAuto, 'revising effort or removing AI must move the score');

  // A task with no estimates keeps falling back to the old deadline heuristic.
  cmdAdd(L, { slug: 'plain', title: '无估时任务', line: 'creative', deadline: '2026-12-10' });
  const plain = readProjection(fixture, { now }).tasks.find((row) => row.slug === 'plain');
  assert.equal(plain.urgencyAuto, undefined);

  console.log('urgency: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
