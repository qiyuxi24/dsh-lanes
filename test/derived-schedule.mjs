import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { layout } from '../lib/foundation/ledger-paths.js';
import { allEntries, entriesFromTasks, occurrences, readSchedule, rebuildSchedule } from '../lib/domain/schedule.js';
import { taskPath, writeTaskAt } from '../lib/primitives/task-io.js';

// The wide model: a task's time rules live in its own body. The timetable is a
// rendering of those rules; `schedule.md` is only a cache, and a legacy entry
// that mirrors a task rule must not double the event.
const fixture = mkdtempSync(join(tmpdir(), 'lanes-derived-'));
try {
  const L = layout(fixture);
  mkdirSync(L.base, { recursive: true });
  mkdirSync(L.tasks, { recursive: true });

  const body = [
    '# 高等数学',
    '',
    '## Goal',
    '跟完课。',
    '',
    '## Schedule',
    '- Mon,Wed 08:30-10:10 | 教西A101 | 1-16',
    '',
    '## Progress',
  ].join('\n');
  writeTaskAt(L, taskPath(L, 'course-math'), { slug: 'course-math', title: '高等数学', kind: 'course', status: 'doing' }, body);

  const derived = entriesFromTasks(L);
  assert.equal(derived.length, 1, 'one task rule must derive one entry');
  assert.equal(derived[0].kind, 'course', 'the entry carries the task kind');
  assert.equal(derived[0].title, '高等数学');

  // A plain task with a rule but no `kind` renders as a generic block.
  writeTaskAt(
    L,
    taskPath(L, 'odd-chore'),
    { slug: 'odd-chore', title: '值班', status: 'todo' },
    '## Schedule\n- Fri 18:00-19:00 | 办公室\n',
  );
  assert.equal(entriesFromTasks(L).find((e) => e.title === '值班').kind, 'block');

  // Expansion from the derived rules: Mon 9/7 and Wed 9/9.
  const occ = occurrences(L, { from: '2026-09-07', to: '2026-09-13', termStart: '2026-09-07' });
  const math = occ.filter((item) => item.title === '高等数学');
  assert.equal(math.length, 2, 'the weekly rule expands to its two weekdays');
  assert.deepEqual(math.map((item) => item.start), ['08:30', '08:30']);

  // A legacy `schedule.md` line mirroring the task rule must collapse to one.
  writeFileSync(
    join(L.base, 'schedule.md'),
    ['---', 'termStart: 2026-09-07', 'updated: 2026-09-01', '---', '', '# Schedule', '',
      '- course | 高等数学 | Mon,Wed 08:30-10:10 | 教西A101 | 1-16', ''].join('\n'),
  );
  assert.equal(allEntries(L).filter((e) => e.title === '高等数学').length, 1, 'a mirrored legacy line must not double');

  // `rebuildSchedule` rewrites the file as a pure cache of task rules and keeps termStart.
  rebuildSchedule(L);
  const rebuilt = readSchedule(L);
  assert.equal(rebuilt.termStart, '2026-09-07');
  assert.equal(rebuilt.entries.length, 2, 'the cache holds exactly the two task rules');
  assert.deepEqual(
    rebuilt.entries.map((entry) => entry.title).sort(),
    ['值班', '高等数学'],
  );

  // A legacy block whose title matches a task that carries NO rules must be
  // preserved: title equality alone is not ownership, and rebuilding must not
  // silently drop a legacy entry just because a same-named task exists.
  const fixture2 = mkdtempSync(join(tmpdir(), 'lanes-derived-orphan-'));
  try {
    const L2 = layout(fixture2);
    mkdirSync(L2.tasks, { recursive: true });
    writeTaskAt(L2, taskPath(L2, 'plain-math'), { slug: 'plain-math', title: '高等数学', status: 'doing' }, '# 高等数学\n');
    writeFileSync(
      join(L2.base, 'schedule.md'),
      ['---', 'termStart: 2026-09-07', '---', '', '# Schedule', '',
        '- course | 高等数学 | Mon 08:00-09:40 | A101 | 1-16', ''].join('\n'),
    );
    rebuildSchedule(L2);
    assert.equal(readSchedule(L2).entries.length, 1, 'a legacy block must survive when the task has no rules');
  } finally {
    rmSync(fixture2, { recursive: true, force: true });
  }

  console.log('derived-schedule: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
