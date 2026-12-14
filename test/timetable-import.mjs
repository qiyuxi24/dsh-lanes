import assert from 'node:assert/strict';

import { withLedger } from './_fixture.mjs';
import { applyTimetable, planTimetable } from '../lib/state/timetable-import.js';
import { cmdAdd } from '../lib/state/task-repo.js';
import { activeTasks } from '../lib/primitives/task-io.js';
import { rulesOf } from '../lib/domain/task-schedule.js';
import { readSchedule } from '../lib/domain/schedule.js';

withLedger('timetable-import', (L) => {
  // An existing task with the same name is where the rows must land, not a new one.
  cmdAdd(L, { slug: 'higher-math', title: '高等数学' });

  const entries = [
    { title: '高等数学', kind: 'course', line: 'Mon 08:00-09:40 | A101 | 1-16' },
    { title: '高等数学', kind: 'course', line: 'Wed 08:00-09:40 | A101 | 1-16' },
    { title: '大学物理', kind: 'course', line: 'Tue 10:00-11:40 | B203 | 1-16' },
    { title: '大学物理', kind: 'course', line: 'Thu 10:00-11:40 | B203 | 1-16' },
    // A duplicate of a row already planned must not double up.
    { title: '大学物理', kind: 'course', line: 'Thu 10:00-11:40 | B203 | 1-16' },
  ];

  const { plan, skipped } = planTimetable(L, entries);
  assert.equal(skipped, 1, 'the repeated row is skipped');
  const attach = plan.find((item) => item.action === 'attach');
  const create = plan.find((item) => item.action === 'create');
  assert.equal(attach.slug, 'higher-math');
  assert.equal(attach.lines.length, 2);
  assert.equal(create.title, '大学物理');
  assert.match(create.slug, /^course-\d{2}$/);
  assert.equal(create.lines.length, 2);

  const { created, attached } = applyTimetable(L, plan);
  assert.equal(created, 1);
  assert.equal(attached, 1);

  const math = activeTasks(L).find((task) => task.meta.slug === 'higher-math');
  assert.equal(rulesOf(math.body).length, 2, 'two rows attached to the existing task');
  const physics = activeTasks(L).find((task) => task.meta.kind === 'course' && task.meta.slug !== 'higher-math');
  assert.ok(physics, 'a course task was created');
  assert.equal(physics.meta.status, 'doing', 'a course starts in progress');
  assert.equal(rulesOf(physics.body).length, 2);

  // Running the same import again is a no-op (idempotent).
  const again = planTimetable(L, entries);
  assert.equal(again.plan.length, 0);
  assert.equal(again.skipped, 5);

  // A hand-written, non-canonical line (unpadded time) must dedupe against the
  // canonical one already on the task, not append a second rule.
  const loose = [{ title: '高等数学', kind: 'course', line: 'Mon 8:00-9:40 | A101 | 1-16' }];
  const loosePlan = planTimetable(L, loose);
  assert.equal(loosePlan.plan.length, 0, 'a non-padded time is the same rule');
  assert.equal(loosePlan.skipped, 1);

  // The cache is rebuilt by the CLI after apply; here just assert the shape is intact.
  assert.ok(Array.isArray(readSchedule(L).entries));

  console.log('timetable-import: ok');
});
