import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProjectionHandler, projectionBody } from '../lib/adapters/routes/panel.js';

const fixture = mkdtempSync(join(tmpdir(), 'todo-bridge-'));
try {
  const base = join(fixture, '_todo');
  mkdirSync(join(base, 'tasks'), { recursive: true });
  writeFileSync(join(base, 'tasks.md'), '# Tasks\n\n- [doing] **live** — Live work → [详情](tasks/live.md)\n- [todo] **next** — Next work → [详情](tasks/next.md)\n');
  writeFileSync(join(base, 'todo.md'), '# Queue\n\n- [doing] live\n- [todo] next\n');
  for (const [slug, status] of [['live', 'doing'], ['next', 'todo']]) {
    writeFileSync(join(base, 'tasks', `${slug}.md`), `---\nslug: "${slug}"\nstatus: "${status}"\n---\n\n## Progress\n`);
  }

  // The panel reads the ledger root, not a session working directory.
  assert.equal(projectionBody(undefined).kind, 'unbound');
  assert.equal(projectionBody('').kind, 'unbound');
  assert.equal(projectionBody(fixture).kind, 'ready');

  const ready = projectionBody(fixture);
  assert.equal(ready.kind, 'ready');
  assert.equal(ready.root, fixture);
  assert.deepEqual(ready.counts, { doing: 1, todo: 1, review: 0, blocked: 0 });
  assert.deepEqual(ready.tasks.map(({ slug }) => slug), ['live', 'next']);

  // A root that exists but holds no ledger is absent, not an error.
  const empty = mkdtempSync(join(tmpdir(), 'todo-bridge-empty-'));
  try {
    assert.equal(projectionBody(empty).kind, 'absent');
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }

  // rootFor is a getter: the handler follows a config change without remounting.
  let current = fixture;
  const handler = createProjectionHandler({ rootFor: () => current });
  const captured = { status: 0, page: '' };
  handler(
    { url: '/lanes/projection' },
    { writeHead(status) { captured.status = status; }, end(page) { captured.page = page; } },
  );
  assert.equal(captured.status, 200);
  assert.equal(JSON.parse(captured.page).kind, 'ready');

  current = undefined;
  const unbound = { status: 0, page: '' };
  handler(
    { url: '/lanes/projection' },
    { writeHead(status) { unbound.status = status; }, end(page) { unbound.page = page; } },
  );
  assert.equal(unbound.status, 200);
  assert.equal(JSON.parse(unbound.page).kind, 'unbound');

  // An orphan handler (no rootFor at all) answers unbound rather than throwing.
  const orphan = { status: 0, page: '' };
  createProjectionHandler()(
    { url: '/lanes/projection' },
    { writeHead(status) { orphan.status = status; }, end(page) { orphan.page = page; } },
  );
  assert.equal(JSON.parse(orphan.page).kind, 'unbound');

  // A closed response must not throw out of the handler.
  createProjectionHandler({ rootFor: () => fixture })(
    { url: '/lanes/projection' },
    { writeHead() { throw new Error('closed'); }, end() {} },
  );
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
console.log('bridge: ok');
