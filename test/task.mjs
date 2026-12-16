import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readProjection } from '../lib/state/projection.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import { nextMilestone, parseChecklist, parseMilestones } from '../lib/domain/milestones.js';
import { snapshot, taskDetail } from '../lib/state/snapshot.js';
import { cmdAdd, cmdSetMilestones, cmdSetSection } from '../lib/state/task-repo.js';
import { createTaskBody, saveTaskBody, taskBody } from '../lib/adapters/routes/tasks.js';

const fixture = mkdtempSync(join(tmpdir(), 'lanes-task-'));
const L = layout(fixture);

// Deadlines are relative to today on purpose. The priority ladder is derived
// from the wall clock, so a literal date silently changes meaning as the
// calendar moves: `2026-12-22` was P3 when this file was written and P2 six
// days before it. `test/ics.mjs` had the same bug and was pinned the same way.
const inDays = (offset) => {
  const at = new Date();
  at.setHours(0, 0, 0, 0);
  at.setDate(at.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

try {
  ensureLayout(L, { scaffold: true, lang: 'zh' });
  cmdAdd(L, { slug: 'lab-report', title: '物理实验报告', description: '每周预习 + 报告', line: 'graded', deadline: inDays(30), goals: [], language: 'zh' });

  // Milestones round-trip through the task file, sorted by date.
  cmdSetMilestones(L, {
    slug: 'lab-report',
    milestones: [
      { date: '2026-12-15', title: '实验 9 预习' },
      { date: '2026-12-08', title: '实验 8 预习', done: false },
      { date: '2026-12-01', title: '实验 7 补交', done: true },
    ],
  });
  const text = readFileSync(join(L.tasks, 'lab-report.md'), 'utf8');
  assert.match(text, /## 里程碑/);
  assert.deepEqual(parseMilestones(text).map((m) => `${m.date}:${m.done ? 'x' : ' '}:${m.title}`), [
    '2026-12-01:x:实验 7 补交',
    '2026-12-08: :实验 8 预习',
    '2026-12-15: :实验 9 预习',
  ]);

  // Sections are editable; a heading inside the content is refused.
  cmdSetSection(L, { slug: 'lab-report', section: 'goal', text: '把 16 周实验报告全部按时交上去' });
  cmdSetSection(L, {
    slug: 'lab-report',
    section: 'subtasks',
    text: [
      { done: true, text: '确认实验 7 补交' },
      { done: false, text: '写实验 8 预习' },
    ],
  });
  assert.match(readFileSync(join(L.tasks, 'lab-report.md'), 'utf8'), /## 子项[\s\S]*- \[x\] 确认实验 7 补交/);
  assert.throws(() => cmdSetSection(L, { slug: 'lab-report', section: 'goal', text: '## 注入' }), /heading/);
  assert.throws(() => cmdSetSection(L, { slug: 'lab-report', section: 'progress', text: 'x' }), /section must be/);
  assert.throws(
    () => cmdSetMilestones(L, { slug: 'lab-report', milestones: [{ date: '2026-02-30', title: 'x' }] }),
    /not a real date/,
  );

  // nextMilestone reports the nearest unfinished node and its distance.
  const next = nextMilestone(parseMilestones(readFileSync(join(L.tasks, 'lab-report.md'), 'utf8')), '2026-12-06');
  assert.equal(next.date, '2026-12-08');
  assert.equal(next.daysLeft, 2);

  // taskDetail carries meta, derived priority, and every section.
  const detail = taskDetail(L, 'lab-report');
  assert.equal(detail.meta.slug, 'lab-report');
  assert.equal(detail.derived.priority, 'P3');
  assert.equal(detail.sections.goal, '把 16 周实验报告全部按时交上去');
  assert.equal(detail.sections.subtasks.length, 2);
  assert.equal(detail.sections.milestones.length, 3);
  assert.equal(parseChecklist(readFileSync(join(L.tasks, 'lab-report.md'), 'utf8')).length, 2);

  // The projection carries milestone progress so the panel can draw x/y.
  const projection = readProjection(fixture);
  assert.equal(projection.kind, 'ready');
  const task = projection.tasks.find((item) => item.slug === 'lab-report');
  assert.equal(task.milestoneTotal, 3);
  assert.equal(task.milestoneDone, 1);
  assert.equal(task.nextMilestone.date, '2026-12-08');

  // The snapshot surfaces only the nearest node, not the whole board again.
  const snap = snapshot(L, { alarm: true, alarmDays: 30 });
  assert.match(snap, /\[Next milestone\]/);
  assert.match(snap, /2026-12-08 实验 8 预习/);
  assert.doesNotMatch(snap, /2026-12-15 实验 9 预习/);

  // Bridge: read, save (status + meta + milestones), create.
  const read = taskBody(fixture, 'lab-report');
  assert.equal(read.ok, true);
  assert.equal(read.sections.milestones.length, 3);

  const saved = saveTaskBody(fixture, {
    slug: 'lab-report',
    status: 'doing',
    meta: { judge: '老师', urgency: 60 },
    milestones: [
      { date: '2026-12-08', title: '实验 8 预习', done: true },
      { date: '2026-12-15', title: '实验 9 预习' },
    ],
  });
  assert.equal(saved.ok, true, saved.message);
  assert.equal(saved.task.meta.status, 'doing');
  assert.equal(saved.task.meta.judge, '老师');
  assert.equal(saved.task.sections.milestones.filter((m) => m.done).length, 1);

  const created = createTaskBody(fixture, { slug: 'mock-exam', title: '一模', line: 'graded', deadline: '2026-12-20' });
  assert.equal(created.ok, true, created.message);
  assert.equal(created.task.meta.slug, 'mock-exam');
  // The editor posts the same `meta` envelope the save route takes.
  const nested = createTaskBody(fixture, {
    slug: 'nested-meta',
    status: 'doing',
    meta: { title: '嵌套标题', line: 'creative', deadline: '2026-12-25', files: ['x.md'], goals: [] },
    sections: { goal: 'g' },
    milestones: [],
  });
  assert.equal(nested.ok, true, nested.message);
  assert.equal(nested.task.meta.title, '嵌套标题');
  assert.equal(nested.task.meta.line, 'C');
  assert.equal(nested.task.meta.status, 'doing');
  assert.deepEqual(nested.task.meta.files, ['x.md']);
  assert.equal(createTaskBody(fixture, { slug: 'BAD SLUG', title: 'x' }).ok, false);

  console.log('task: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
