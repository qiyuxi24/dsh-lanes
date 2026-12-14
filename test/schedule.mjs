import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addEntry, occurrences, readSchedule, removeEntry, scheduleSummary } from '../lib/domain/schedule.js';
import { sameEventTitle } from '../lib/primitives/schedule-parse.js';
import { cmdAdd } from '../lib/state/task-repo.js';
import { layout } from '../lib/foundation/ledger-paths.js';

const fixture = mkdtempSync(join(tmpdir(), 'lanes-schedule-'));
try {
  const L = layout(fixture);
  mkdirSync(L.base, { recursive: true });

  // A one-off exam has no `weeks` and no `place`: those keys must be ABSENT from
  // the summary, not present-and-undefined, or the tool reply is rejected as
  // "value is not lossless JSON".
  addEntry(L, { kind: 'exam', title: '智能计算系统概论 期末', when: '2026-12-16 10:30-12:30', place: '教西B1-203' });
  addEntry(L, { kind: 'course', title: '高等数学', when: 'Mon 08:00-09:40', place: '教西A101', weeks: '1-16', termStart: '2026-09-07' });

  const summary = scheduleSummary(L);
  assert.equal(summary.entries.length, 2);
  for (const entry of summary.entries) {
    for (const [key, value] of Object.entries(entry)) {
      assert.notEqual(value, undefined, `entry.${key} is undefined and would break the tool reply`);
    }
  }
  assert.equal(Object.hasOwn(summary.entries[0], 'weeks'), false, 'a one-off entry must not carry a weeks key');
  assert.equal(Object.hasOwn(summary.entries[0], 'place'), true);

  // The whole summary must survive a strict JSON round-trip.
  assert.deepEqual(JSON.parse(JSON.stringify(summary)).entries, summary.entries);

  const week = occurrences(L, { from: '2026-09-07', to: '2026-09-13' });
  assert.equal(week.length, 1);
  assert.equal(week[0].title, '高等数学');

  // That week also hosts the regular Monday lecture, so pick the exam out.
  const examWeek = occurrences(L, { from: '2026-12-14', to: '2026-12-18' });
  const exam = examWeek.find((item) => item.kind === 'exam');
  assert.ok(exam, 'the one-off exam did not expand');
  assert.equal(exam.date, '2026-12-16');
  assert.equal(exam.start, '10:30');
  assert.equal(exam.end, '12:30');

  removeEntry(L, { index: 2 });
  assert.equal(scheduleSummary(L).entries.length, 1);

  // The header decodes through the one frontmatter reader: a legacy file whose
  // values were written with quotes reads back without them, and `termStart`
  // still validates as a day.
  writeFileSync(join(L.base, 'schedule.md'), '---\ntermStart: "2026-09-07"\nupdated: "2026-09-01"\n---\n\n# Schedule\n\n- course | 线性代数 | Tue 10:00-11:40 | 教西A102 | 1-16\n');
  const quoted = readSchedule(L);
  assert.equal(quoted.termStart, '2026-09-07', 'a quoted termStart must decode once');
  assert.equal(quoted.entries.length, 1);
  assert.equal(quoted.entries[0].title, '线性代数');

  // One event, one record. Title folding only removes a "(…)" detail, so the
  // task "大学英语六级 CET-6（15:00）" and the schedule "大学英语六级 CET-6" are
  // the same event, while `高等数学` must NOT match `高等数学作业`.
  assert.equal(sameEventTitle('大学英语六级 CET-6（2026-12-12 15:00）', '大学英语六级 CET-6'), true);
  assert.equal(sameEventTitle('高等数学作业', '高等数学'), false);
  assert.equal(sameEventTitle('', ''), false);

  cmdAdd(L, { slug: 'exam-cet6', title: '大学英语六级 CET-6（2026-12-12 15:00）', deadline: '2026-12-12' });
  assert.throws(
    () => addEntry(L, { kind: 'exam', title: '大学英语六级 CET-6', when: '2026-12-12 15:00-17:25' }),
    /already a task/,
  );
  addEntry(L, { kind: 'meeting', title: '组会', when: '2026-12-20 19:00-21:00' });
  assert.throws(
    () => cmdAdd(L, { slug: 'group-meeting', title: '组会', deadline: '2026-12-20' }),
    /already in the schedule/,
  );

  console.log('schedule: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
