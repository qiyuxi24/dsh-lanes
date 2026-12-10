import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const mod = await import('../lib/index.js');
const { initBody } = await import('../lib/routes/panel.js');
process.env.LANES_REMINDERS = 'off';

assert.deepEqual(
  [...mod.inject].sort(),
  ['sessions', 'systemPrompt', 'tools', 'webServer', 'workingDirectory'],
  'the plugin must inject webServer and sessions, otherwise the projection route is never registered',
);

const fixture = mkdtempSync(join(tmpdir(), 'lanes-route-'));
const base = join(fixture, '_todo');
mkdirSync(join(base, 'tasks'), { recursive: true });
writeFileSync(join(base, 'tasks.md'), '# Tasks\n\n- [todo] **one** — Only task → [详情](tasks/one.md)\n');
writeFileSync(join(base, 'todo.md'), '# Queue\n\n- [todo] one\n');
writeFileSync(join(base, 'tasks', 'one.md'), '---\nslug: "one"\nstatus: "todo"\n---\n\n## Progress\n');

try {
  const registered = [];
  const ctx = {
    systemPrompt: { section() {} },
    tools: { define() {} },
    effect(fn) {
      const dispose = fn();
      return typeof dispose === 'function' ? dispose : () => {};
    },
    on() {},
    get() {
      throw new Error('ctx.get must not be used for injected services');
    },
    webServer: { register(definition) { registered.push(definition); } },
    sessions: { list: () => [] },
  };

  mod.apply(ctx, { root: fixture });
  assert.equal(registered.length, 16, 'apply must register every /lanes route');
  assert.deepEqual(
    registered.map((definition) => definition.path).sort(),
    [
      '/lanes/archive',
      '/lanes/backup',
      '/lanes/client-log',
      '/lanes/complete',
      '/lanes/export',
      '/lanes/ics',
      '/lanes/init',
      '/lanes/profile',
      '/lanes/projection',
      '/lanes/search',
      '/lanes/section',
      '/lanes/task',
      '/lanes/task-create',
      '/lanes/task-drop',
      '/lanes/task-restore',
      '/lanes/templates',
    ],
  );
  for (const definition of registered) {
    assert.equal(definition.kind, 'prefix');
    assert.equal(typeof definition.handler, 'function');
  }
  const projection = registered.find((definition) => definition.path === '/lanes/projection');
  const complete = registered.find((definition) => definition.path === '/lanes/complete');

  const captured = { status: 0, page: '' };
  projection.handler(
    { url: '/lanes/projection' },
    { writeHead(status) { captured.status = status; }, end(page) { captured.page = page; } },
  );
  assert.equal(captured.status, 200);
  assert.equal(JSON.parse(captured.page).kind, 'ready');
  assert.equal(JSON.parse(captured.page).root, fixture);

  const refused = { status: 0, page: '' };
  complete.handler(
    { method: 'GET', url: '/lanes/complete' },
    { writeHead(status) { refused.status = status; }, end(page) { refused.page = page; } },
  );
  assert.equal(refused.status, 400);
  assert.equal(JSON.parse(refused.page).kind, 'invalid');

  // The preview route must return the same section the prompt gets: the banner,
  // the rules and the current snapshot — not an empty stub.
  const section = registered.find((definition) => definition.path === '/lanes/section');
  const preview = { status: 0, page: '' };
  section.handler(
    { url: '/lanes/section' },
    { writeHead(status) { preview.status = status; }, end(page) { preview.page = page; } },
  );
  assert.equal(preview.status, 200);
  const previewBody = JSON.parse(preview.page);
  assert.equal(previewBody.ok, true);
  assert.equal(previewBody.enabled, true);
  assert.match(previewBody.text, /\[lanes · cross-session tasks and context/, 'the preview must carry the section banner');
  assert.match(previewBody.text, /\[Current todo snapshot\]/, 'the preview must include the snapshot');

  // The first-run button scaffolds a brand-new ledger through the same helper
  // the route uses. An empty directory becomes a ready `_todo/`, and an
  // unresolved root is reported rather than guessed.
  const emptyRoot = mkdtempSync(join(tmpdir(), 'lanes-init-'));
  try {
    assert.equal(initBody(undefined, {}).kind, 'unbound');
    const created = initBody(emptyRoot, { language: 'zh' });
    assert.equal(created.ok, true);
    assert.equal(created.kind, 'created');
    assert.ok(existsSync(join(emptyRoot, '_todo', 'tasks.md')), 'init must create the index');
    assert.ok(existsSync(join(emptyRoot, '_todo', 'todo.md')), 'init must create the queue');
  } finally {
    rmSync(emptyRoot, { recursive: true, force: true });
  }

  console.log('route: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
