import assert from 'node:assert/strict';

import { withLedger } from './_fixture.mjs';
import { cmdAdd } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';
import { taskDetail } from '../lib/state/snapshot.js';

// A task's time rules are written through the normal create/edit commands and
// read back from the same `## Schedule` section the timetable renders from.
withLedger('schedule-rules', (L) => {
  cmdAdd(L, {
    slug: 'higher-math',
    title: '高等数学',
    line: 'graded',
    schedule: ['Mon,Wed 08:30-10:10 | 教西A101 | 1-16', 'Fri 14:00-15:40 | 教西B203 | even:2-16'],
  });

  const detail = taskDetail(L, 'higher-math');
  assert.equal(detail.sections.schedule.length, 2, 'two rules must land in the task body');
  assert.equal(detail.sections.schedule[0].when.kind, 'weekly');
  assert.equal(detail.sections.schedule[0].place, '教西A101');
  assert.equal(detail.sections.schedule[0].line, 'Mon,Wed 08:30-10:10 | 教西A101 | 1-16');
  assert.equal(detail.sections.schedule[1].weeks.parity, 'even');

  // A task with no `schedule` argument stays an ordinary task — no empty section.
  cmdAdd(L, { slug: 'plain', title: '普通任务' });
  assert.deepEqual(taskDetail(L, 'plain').sections.schedule, []);

  // Edit replaces the whole rule list.
  cmdEdit(L, { slug: 'higher-math', schedule: ['Tue 10:00-11:40 | 教西A102 | 1-16'] });
  const replaced = taskDetail(L, 'higher-math').sections.schedule;
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].when.days[0], 1, 'Tuesday is day 1');

  // An empty array or null clears the section entirely.
  cmdEdit(L, { slug: 'higher-math', schedule: [] });
  assert.deepEqual(taskDetail(L, 'higher-math').sections.schedule, []);
  cmdEdit(L, { slug: 'higher-math', schedule: ['Wed 08:00-09:40'] });
  cmdEdit(L, { slug: 'higher-math', schedule: null });
  assert.deepEqual(taskDetail(L, 'higher-math').sections.schedule, []);

  // A malformed line is refused, not silently dropped.
  assert.throws(() => cmdEdit(L, { slug: 'higher-math', schedule: ['not a time'] }), /invalid schedule rule/);
  assert.throws(() => cmdAdd(L, { slug: 'bad', title: '坏规则', schedule: ['2026-12-16 10:30-12:30 | room | 1-16'] }), /invalid schedule rule/);

  console.log('schedule-rules: ok');
});
