import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { priorityFor } from '../lib/primitives/dates.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { snapshot } from '../lib/state/snapshot.js';
import { readTask } from '../lib/primitives/task-io.js';
import { cmdAdd, cmdStatus } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';

import { withLedger } from './_fixture.mjs';

const fixture = (fn) => withLedger('edit', fn);

const iso = (offsetDays) => {
  const at = new Date();
  at.setHours(0, 0, 0, 0);
  at.setDate(at.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

test('todo_edit sets a deadline that was absent and derives the priority from it', () => fixture((L) => {
  cmdAdd(L, { slug: 'grow', title: 'Grow', line: 'main' });
  assert.equal(readTask(L, 'grow').meta.deadline, undefined);
  assert.equal(priorityFor(readTask(L, 'grow').meta).priority, 'P3');

  cmdEdit(L, { slug: 'grow', deadline: iso(2) });
  const meta = readTask(L, 'grow').meta;
  assert.equal(meta.deadline, iso(2));
  const derived = priorityFor(meta);
  assert.equal(derived.priority, 'P1', 'a deadline two days out must derive P1');
  assert.equal(derived.source, 'derived', 'an edit must not fake a human priority override');
}));

test('todo_edit moves a deadline and the derived ladder follows it', () => fixture((L) => {
  cmdAdd(L, { slug: 'exam', title: 'Exam', line: 'graded', deadline: iso(30) });
  assert.equal(priorityFor(readTask(L, 'exam').meta).priority, 'P3');
  cmdEdit(L, { slug: 'exam', deadline: iso(-1) });
  assert.equal(priorityFor(readTask(L, 'exam').meta).priority, 'P0', 'an overdue task must derive P0');
}));

test('todo_edit clears a deadline with null and the countdown board goes quiet', () => fixture((L) => {
  cmdAdd(L, { slug: 'soon', title: 'Soon', line: 'graded', deadline: iso(3) });
  assert.match(snapshot(L), /\[Deadline board\]/, 'a task due in 3 days must raise the board');
  cmdEdit(L, { slug: 'soon', deadline: null });
  assert.equal(readTask(L, 'soon').meta.deadline, undefined);
  assert.doesNotMatch(snapshot(L), /\[Deadline board\]/, 'clearing the only deadline must clear the board');
}));

test('todo_edit rejects an impossible calendar date instead of storing it', () => fixture((L) => {
  cmdAdd(L, { slug: 'bad', title: 'Bad', line: 'main' });
  assert.throws(() => cmdEdit(L, { slug: 'bad', deadline: '2026-02-30' }), /must be YYYY-MM-DD/);
  assert.throws(() => cmdEdit(L, { slug: 'bad', deadline: '2026/02/01' }), /YYYY-MM-DD/);
  assert.throws(() => cmdEdit(L, { slug: 'bad', deadline: '2026-03-01 25:00' }), /YYYY-MM-DD/);
  assert.equal(readTask(L, 'bad').meta.deadline, undefined, 'a rejected edit must not write');
  // A deadline may carry a minute; the derived ladder still uses the day.
  cmdEdit(L, { slug: 'bad', deadline: `${iso(2)} 09:30` });
  assert.equal(readTask(L, 'bad').meta.deadline, `${iso(2)} 09:30`);
  assert.equal(priorityFor(readTask(L, 'bad').meta).priority, 'P1');
}));

test('todo_edit enforces the no-judge cap when moving a task onto lane D', () => fixture((L) => {
  cmdAdd(L, { slug: 'tinker', title: 'Tinker', line: 'explore' });
  cmdAdd(L, { slug: 'other', title: 'Other', line: 'main' });
  assert.throws(() => cmdEdit(L, { slug: 'other', line: 'explore' }), /explore lane is full/);
  assert.equal(readTask(L, 'other').meta.line, 'B', 'a rejected lane move must not write');
}));

test('todo_edit sets the placeholder judge on lane D and clears it on leaving', () => fixture((L) => {
  cmdAdd(L, { slug: 'play', title: 'Play', line: 'main' });
  cmdEdit(L, { slug: 'play', line: 'explore' });
  assert.equal(readTask(L, 'play').meta.judge, 'none');
  cmdEdit(L, { slug: 'play', line: 'creative' });
  assert.equal(readTask(L, 'play').meta.judge, undefined, 'leaving the no-judge lane drops the "none" placeholder');
}));

test('todo_edit stores a human priority override and can drop it again', () => fixture((L) => {
  cmdAdd(L, { slug: 'urgent', title: 'Urgent', line: 'main', deadline: iso(30) });
  cmdEdit(L, { slug: 'urgent', priority: 'P0' });
  let meta = readTask(L, 'urgent').meta;
  assert.equal(meta.priority, 'P0');
  assert.equal(meta.prioritySource, 'human');
  assert.equal(priorityFor(meta).priority, 'P0', 'a human override outranks the deadline');

  cmdEdit(L, { slug: 'urgent', priority: 'derived' });
  meta = readTask(L, 'urgent').meta;
  assert.equal(meta.priority, undefined);
  assert.equal(meta.prioritySource, undefined);
  assert.equal(priorityFor(meta).priority, 'P3', 'dropping the override returns to the derived ladder');
  assert.throws(() => cmdEdit(L, { slug: 'urgent', priority: 'P9' }), /P0 \/ P1/);
}));

test('todo_edit replaces and clears the file list', () => fixture((L) => {
  cmdAdd(L, { slug: 'doc', title: 'Doc', line: 'creative', files: ['a.md'] });
  cmdEdit(L, { slug: 'doc', files: ['a.md', 'b.md'] });
  assert.deepEqual(readTask(L, 'doc').meta.files, ['a.md', 'b.md']);
  cmdEdit(L, { slug: 'doc', files: null });
  assert.deepEqual(readTask(L, 'doc').meta.files, []);
}));

test('todo_edit keeps the frontmatter in canonical order however the fields are set', () => fixture((L) => {
  cmdAdd(L, { slug: 'order', title: 'Order', line: 'main' });
  cmdEdit(L, { slug: 'order', deadline: iso(9), judge: 'reviewer' });
  cmdEdit(L, { slug: 'order', line: 'graded' });
  const text = readFileSync(join(L.tasks, 'order.md'), 'utf8');
  const header = text.slice(0, text.indexOf('---', 3));
  const keys = header
    .split(/\r?\n/)
    .map((line) => line.match(/^([a-z_-]+):/)?.[1])
    .filter(Boolean);
  assert.deepEqual(
    keys,
    ['slug', 'title', 'status', 'line', 'deadline', 'judge', 'updated'],
    'meta order must not depend on the order fields were edited',
  );
}));

test('todo_edit leaves the body and the index row intact', () => fixture((L) => {
  cmdAdd(L, { slug: 'keep', title: 'Keep', description: 'Keeps its body', line: 'main' });
  const before = readTask(L, 'keep').body;
  cmdEdit(L, { slug: 'keep', deadline: iso(5) });
  assert.equal(readTask(L, 'keep').body, before, 'editing metadata must not touch the markdown body');

  const index = readFileSync(L.index, 'utf8');
  assert.match(index, /^- \[todo\] \*\*keep\*\* — Keep/m, 'the index shows the short title as its label');
  cmdEdit(L, { slug: 'keep', title: 'Renamed' });
  assert.match(readFileSync(L.index, 'utf8'), /— Renamed\b/m, 'a retitle shows the new short name in the index');
  assert.equal(readTask(L, 'keep').meta.description, 'Keeps its body', 'the detailed description survives a retitle');
}));

test('todo_edit records each change in the ledger log and reports it', () => fixture((L) => {
  cmdAdd(L, { slug: 'logged', title: 'Logged', line: 'main' });
  const said = cmdEdit(L, { slug: 'logged', line: 'graded', deadline: iso(10) });
  assert.match(said, /lane → graded/);
  assert.match(said, /deadline →/);
  const log = readFileSync(L.log, 'utf8');
  assert.match(log, /todo_edit logged — lane → graded; deadline →/);
}));

test('todo_edit is a no-op when nothing changes', () => fixture((L) => {
  cmdAdd(L, { slug: 'same', title: 'Same', line: 'main', deadline: iso(4) });
  const before = readFileSync(join(L.tasks, 'same.md'), 'utf8');
  const said = cmdEdit(L, { slug: 'same', line: 'main', deadline: iso(4) });
  assert.match(said, /nothing to change/);
  assert.equal(readFileSync(join(L.tasks, 'same.md'), 'utf8'), before, 'a no-op must not rewrite the file');
}));

test('todo_edit rejects an unknown task and an invalid slug', () => fixture((L) => {
  cmdAdd(L, { slug: 'real', title: 'Real', line: 'main' });
  assert.throws(() => cmdEdit(L, { slug: 'ghost', deadline: iso(1) }), /Task not found/);
  assert.throws(() => cmdEdit(L, { slug: 'Bad Slug', deadline: iso(1) }), /invalid task slug/);
}));

test('todo_edit can change a completed-status label without moving the state', () => fixture((L) => {
  cmdAdd(L, { slug: 'stay', title: 'Stay', line: 'main' });
  cmdStatus(L, { slug: 'stay', state: 'review' });
  cmdEdit(L, { slug: 'stay', judge: 'owner' });
  assert.equal(readTask(L, 'stay').meta.status, 'review', 'editing metadata must not move the state machine');
}));
