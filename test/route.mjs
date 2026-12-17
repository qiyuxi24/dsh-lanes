import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const mod = await import('../lib/index.js');
const { initBody } = await import('../lib/adapters/routes/panel.js');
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
  assert.equal(registered.length, 19, 'apply must register every /lanes route');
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
      '/lanes/resource-open',
      '/lanes/resource-preview',
      '/lanes/resource-probe',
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
    // The policy is written out, not inherited from the host's `?? 'required'`
    // default: the field is the evidence that these routes are behind the
    // admission step `engines.dsh` now requires the host to have.
    assert.equal(definition.auth, 'required', `${definition.path} must be registered with auth: 'required'`);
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

  // The resource routes: preview must return JSON text for a text file and
  // STREAM the image (never JSON), and all three must refuse an unregistered
  // target instead of reading or opening it.
  const { cmdAdd, cmdSetResources } = await import('../lib/state/task-repo.js');
  const { layout } = await import('../lib/foundation/ledger-paths.js');
  const { writeFileSync, mkdirSync } = await import('node:fs');
  const streamModule = await import('node:stream');
  const resRoot = mkdtempSync(join(tmpdir(), 'lanes-route-res-'));
  try {
    const L = layout(resRoot);
    mkdirSync(join(resRoot, 'docs'), { recursive: true });
    writeFileSync(join(resRoot, 'docs', 'note.md'), '# hi\n', 'utf8');
    writeFileSync(join(resRoot, 'docs', 'pic.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    cmdAdd(L, { slug: 'res', title: 'Res' });
    cmdSetResources(L, { slug: 'res', resources: [{ kind: 'file', target: 'docs/note.md' }, { kind: 'file', target: 'docs/pic.png' }] });

    const previewRoute = registered.find((definition) => definition.path === '/lanes/resource-preview');
    // The mounted handlers read the fixture root; drive the same handlers bound
    // to this test ledger so the task under test is the one being probed.
    const { createPreviewHandler, probeBody, openBody } = await import('../lib/adapters/routes/resources.js');
    const previewRouteFor = createPreviewHandler({ rootFor: () => resRoot });
    void previewRoute;

    const drive = (handler, req) => new Promise((done) => {
      const chunks = [];
      const { Writable } = streamModule;
      const res = new Writable({
        write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb(); },
        final(cb) { cb(); },
      });
      res.headers = {};
      res.writeHead = function writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers ?? {}); };
      res.on('finish', () => done({ status: res.status, headers: res.headers, body: Buffer.concat(chunks) }));
      handler(req, res);
    });

    // Text preview comes back as JSON with the content.
    const text = await drive(previewRouteFor, { url: `/lanes/resource-preview?slug=res&target=${encodeURIComponent('docs/note.md')}` });
    assert.equal(text.status, 200);
    assert.equal(JSON.parse(text.body.toString('utf8')).text, '# hi\n');

    // Image preview streams the bytes with an image content type, not JSON.
    const image = await drive(previewRouteFor, { url: `/lanes/resource-preview?slug=res&target=${encodeURIComponent('docs/pic.png')}` });
    assert.equal(image.status, 200);
    assert.match(image.headers['content-type'], /^image\/png/);
    assert.throws(() => JSON.parse(image.body.toString('utf8')), 'the image body must not be JSON');

    // A target that is not one of the task's resources is refused.
    const bad = await drive(previewRouteFor, { url: `/lanes/resource-preview?slug=res&target=${encodeURIComponent('docs/other.md')}` });
    assert.equal(bad.status, 404);
    assert.equal(JSON.parse(bad.body.toString('utf8')).kind, 'not-a-resource');

    // Probe reports existence and size for the registered paths; the body
    // functions are what the POST handlers delegate to.
    const probed = probeBody(resRoot, { slug: 'res' });
    assert.equal(probed.items.length, 2);
    assert.ok(probed.items.every((item) => item.exists === true));
    assert.equal(probed.items.find((item) => item.target === 'docs/note.md').size, 5);

    // Open refuses an unregistered target, and an unbound root, without
    // starting any process.
    assert.equal(openBody(resRoot, { slug: 'res', target: 'docs/other.md' }).kind, 'not-openable');
    assert.equal(openBody(resRoot, { slug: 'res', target: 'docs/absent.md' }).kind, 'not-openable');
    assert.equal(probeBody(undefined, { slug: 'res' }).kind, 'unbound');
  } finally {
    rmSync(resRoot, { recursive: true, force: true });
  }

  console.log('route: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
