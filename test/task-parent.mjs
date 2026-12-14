import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { withLedger } from './_fixture.mjs';
import { cmdAdd } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';
import { taskDetail } from '../lib/state/snapshot.js';
import { occurrences } from '../lib/domain/schedule.js';

withLedger('task-parent', (L) => {
  // A child task belongs to a larger project (its `parent` is a membership
  // link, not a dependency).
  cmdAdd(L, { slug: 'kaoyan', title: '考研' });
  cmdAdd(L, { slug: 'kaoyan-math', title: '考研数学', parent: 'kaoyan', deadline: '2026-12-20' });
  assert.equal(taskDetail(L, 'kaoyan-math').meta.parent, 'kaoyan');

  assert.throws(() => cmdAdd(L, { slug: 'orphan', title: '孤儿', parent: 'nope' }), /parent task not found/);
  assert.throws(() => cmdAdd(L, { slug: 'self', title: '自己', parent: 'self' }), /own parent/);

  cmdEdit(L, { slug: 'kaoyan-math', parent: null });
  assert.equal(taskDetail(L, 'kaoyan-math').meta.parent, undefined);

  // Every time point carries the task it came from, so a course's own timeline
  // can be rebuilt from the occurrences.
  writeFileSync(join(L.base, 'schedule.md'), '---\ntermStart: 2026-09-07\n---\n\n# Schedule\n');
  cmdAdd(L, { slug: 'course-a', title: '课程A', kind: 'course', schedule: ['Mon 08:00-09:40 | A101 | 1-2'] });
  const week = occurrences(L, { from: '2026-09-07', to: '2026-09-13' });
  const hit = week.find((item) => item.title === '课程A');
  assert.ok(hit, 'the weekly rule must expand in week 1');
  assert.equal(hit.slug, 'course-a', 'an occurrence must carry its origin task slug');

  console.log('task-parent: ok');
});
