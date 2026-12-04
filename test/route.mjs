import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const mod = await import('../lib/index.js');

assert.deepEqual(
  [...mod.inject].sort(),
  ['sessions', 'systemPrompt', 'tools', 'webServer', 'workingDirectory'],
  'the plugin must inject webServer and sessions, otherwise the projection route is never registered',
);

const fixture = mkdtempSync(join(tmpdir(), 'rails-route-'));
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
  assert.equal(registered.length, 5, 'apply must register the projection, complete, profile, task and task-create routes');
  assert.deepEqual(
    registered.map((definition) => definition.path).sort(),
    ['/rails/complete', '/rails/profile', '/rails/projection', '/rails/task', '/rails/task-create'],
  );
  for (const definition of registered) {
    assert.equal(definition.kind, 'prefix');
    assert.equal(typeof definition.handler, 'function');
  }
  const projection = registered.find((definition) => definition.path === '/rails/projection');
  const complete = registered.find((definition) => definition.path === '/rails/complete');

  const captured = { status: 0, page: '' };
  projection.handler(
    { url: '/rails/projection' },
    { writeHead(status) { captured.status = status; }, end(page) { captured.page = page; } },
  );
  assert.equal(captured.status, 200);
  assert.equal(JSON.parse(captured.page).kind, 'ready');
  assert.equal(JSON.parse(captured.page).root, fixture);

  const refused = { status: 0, page: '' };
  complete.handler(
    { method: 'GET', url: '/rails/complete' },
    { writeHead(status) { refused.status = status; }, end(page) { refused.page = page; } },
  );
  assert.equal(refused.status, 400);
  assert.equal(JSON.parse(refused.page).kind, 'invalid');

  console.log('route: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
