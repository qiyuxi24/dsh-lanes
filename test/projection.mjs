import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readProjection } from '../lib/state/projection.js';

const fixture = mkdtempSync(join(tmpdir(), 'lanes-projection-'));
try {
  // A root with no ledger yet is absent, not an error.
  assert.equal(readProjection(fixture).kind, 'absent');
  assert.equal(existsSync(join(fixture, '_todo')), false);

  const base = join(fixture, '_todo');
  mkdirSync(join(base, 'tasks'), { recursive: true });
  // An index that lists tasks with no detail files describes nothing: the task
  // files are the source of truth now, so a stale index alone yields no tasks.
  writeFileSync(join(base, 'tasks.md'), '# Tasks\n\n- [review] **review-task** — Awaiting signoff → [详情](tasks/review-task.md)\n- [doing] **active-task** — Current work → [详情](tasks/active-task.md)\n');
  writeFileSync(join(base, 'todo.md'), '# Queue\n\n- [review] review-task\n- [doing] active-task\n');
  const empty = readProjection(fixture);
  assert.equal(empty.kind, 'ready');
  assert.equal(empty.tasks.length, 0, 'index rows without task files must not become tasks');

  // Write the detail files. Their frontmatter is what the projection reads, even
  // where the on-disk index disagrees (next-task is `todo` here, `doing` below).
  for (const [slug, status] of [['review-task', 'review'], ['active-task', 'doing'], ['next-task', 'todo'], ['blocked-task', 'blocked'], ['drift-task', 'doing']]) {
    writeFileSync(join(base, 'tasks', `${slug}.md`), `---\nslug: ${slug}\nstatus: ${status}\ntitle: ${slug}\n---\n\n## Progress\n`);
  }
  writeFileSync(join(base, 'tasks.md'), '# Tasks\n\n- [doing] **next-task** — wrong index row → [详情](tasks/next-task.md)\n');
  writeFileSync(join(base, 'todo.md'), '# Queue\n\n- [todo] next-task\n');
  const snapshot = readProjection(fixture);
  assert.equal(snapshot.kind, 'ready');
  assert.equal(snapshot.root, fixture);
  assert.deepEqual(snapshot.tasks.map(({ slug }) => slug), ['active-task', 'drift-task', 'next-task', 'review-task', 'blocked-task']);
  assert.equal(snapshot.tasks.find((t) => t.slug === 'next-task').status, 'todo', 'the detail file status wins over a stale index row');
  assert.deepEqual(snapshot.counts, { doing: 2, todo: 1, review: 1, blocked: 1 });

  // A malformed detail file (no valid status) is genuinely inconsistent.
  writeFileSync(join(base, 'tasks', 'broken.md'), '---\nslug: broken\ntitle: Broken\n---\n\n## Progress\n');
  assert.equal(readProjection(fixture).kind, 'inconsistent');
  rmSync(join(base, 'tasks', 'broken.md'));

  // The projection must decode a task header through the one frontmatter
  // reader, not a second regex: a value written with JSON escaping survives
  // verbatim, and a stored human priority override outranks the deadline
  // ladder exactly as `taskDetail` reports it.
  writeFileSync(
    join(base, 'tasks', 'quoted.md'),
    '---\nslug: quoted\nstatus: todo\ntitle: Quoted\nline: B\njudge: "Dr \\"Q\\" Smith"\npriority: P0\nprioritySource: human\ndeadline: "2099-12-31 09:30"\ngoals: ["g-one", "g-two"]\n---\n\n## Progress\n',
  );
  const quoted = readProjection(fixture).tasks.find((task) => task.slug === 'quoted');
  assert.equal(quoted.judge, 'Dr "Q" Smith', 'a quoted frontmatter value must decode once, not twice');
  assert.equal(quoted.priority, 'P0', 'a stored human override must reach the projection');
  assert.equal(quoted.dueDate, '2099-12-31');
  assert.equal(quoted.dueTime, '09:30');
  assert.deepEqual(quoted.goals, ['g-one', 'g-two'], 'a JSON array field decodes as an array');
  rmSync(join(base, 'tasks', 'quoted.md'));

  // The projection is a pure function of the root: no cwd lookup, no upward walk.
  const nested = join(fixture, 'deep', 'nested');
  mkdirSync(nested, { recursive: true });
  assert.equal(readProjection(fixture).kind, 'ready');
  assert.equal(readProjection(nested).kind, 'absent');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
console.log('projection: ok');
