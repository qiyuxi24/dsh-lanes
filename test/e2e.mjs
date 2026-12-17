// End to end through the real plugin surface.
//
// Every other test drives one module. This one mounts the plugin exactly as the
// host does, then walks the whole lifecycle — init, add, status, note, the
// closure gate, list, snapshot — and calls five mounted routes over real
// http request/response objects. A refactor that leaves every module importable
// but breaks the wiring between them shows up here and nowhere else.
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';

const fixture = mkdtempSync(join(tmpdir(), 'lanes-e2e-'));
process.env.LANES_ROOT = fixture;
process.env.LANES_REMINDERS = 'off';

const plugin = (await import('../lib/index.js')).default;

const tools = new Map();
const routes = new Map();
let section;
let turnStopping;

const services = {
  workingDirectory: { get: () => fixture },
  sessions: { list: () => [], get: () => undefined },
  tools: { register: (d) => tools.set(d.name, d) },
  systemPrompt: { section: (d) => { section = d; } },
  webServer: { register: (r) => { routes.set(r.path, r); return () => {}; } },
  on: (event, handler) => { if (event === 'agent/turn-stopping') turnStopping = handler; },
};
const ctx = new Proxy(services, {
  get(t, k) {
    if (typeof k === 'symbol' || k in t) return Reflect.get(t, k);
    throw new TypeError(`service ${String(k)} is not injected`);
  },
});

const problems = [];
const check = (ok, message) => { if (!ok) problems.push(message); };

plugin.apply(ctx, {});

const exec = { agent: { session: { id: 'review-session' } } };
const run = (name, args = {}) => tools.get(name).execute(args, exec);

// --- tools -------------------------------------------------------------
check(tools.size === 13, `expected 13 tools, got ${tools.size}`);
check(routes.size === 19, `expected 19 panel routes, got ${routes.size}`);

// Every panel route must declare `auth: 'required'` in the registration itself.
// The host's default is the same policy (`auth ?? 'required'`), so this is not
// about behaviour today — it is about the field existing in the source, which is
// what lets `engines.dsh` be read as a claim about admission and not a guess.
// The catalog reviewer flagged exactly this: the routes were registered without
// the field on a host range that also admitted servers with no admission at all.
const anonymousRoutes = [...routes.values()].filter((route) => route.auth !== 'required');
check(
  anonymousRoutes.length === 0,
  `every panel route must be registered with auth: 'required'; ${anonymousRoutes.map((r) => r.path).join(', ')} is not`,
);
check(typeof turnStopping === 'function', 'turn-stopping auto-log was not registered');
check(section?.name === 'lanes' && section?.order === 180, 'prompt section name/order is wrong');

const emptySection = section.text({ agent: { session: {} } });
check(emptySection.includes('has no ledger yet'), 'the empty-ledger section lost its wording');
check(!emptySection.includes('section unavailable'), 'the section rendered the failure fallback');

await run('todo_init', {});
check(existsSync(join(fixture, '_todo', 'tasks.md')), 'todo_init did not create tasks.md');

const added = await run('todo_add', {
  slug: 'review-e2e',
  title: 'Review the split end to end',
  line: 'main',
  deadline: '2099-01-01',
  effortHuman: 2,
});
check(added.ok !== false, `todo_add failed: ${JSON.stringify(added).slice(0, 120)}`);

await run('todo_update', { slug: 'review-e2e', state: 'doing' });
await run('todo_note', { note: 'review in progress' });

// The tools are synchronous and throw on refusal, so this has to be a real
// try/catch: the closure gate is the rule that a task cannot be closed on the
// agent's word alone.
let refused = { ok: true };
try {
  run('todo_close', { slug: 'review-e2e', outcome: 'complete', evidence: '', signoff: '' });
} catch (error) {
  refused = { ok: false, message: error.message };
}
check(refused.ok === false, 'todo_complete closed a task with no evidence and no signoff');

const listed = await run('todo_context', { action: 'list' });
check(JSON.stringify(listed).includes('review-e2e'), 'todo_context list did not show the new task');

const snapshot = section.text({ agent: { session: { id: 'review-session' } } });
check(snapshot.includes('review-e2e'), 'the populated snapshot does not mention the task');
check(!snapshot.includes('has no ledger yet'), 'the snapshot still claims there is no ledger');

// --- routes over real http objects -------------------------------------
function callRoute(path, { method = 'GET', url = path, body } = {}) {
  return new Promise((resolve, reject) => {
    const route = routes.get(path);
    if (!route) return reject(new Error(`route ${path} is not mounted`));
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = {};
    req.resume = () => {};
    const chunks = [];
    const res = {
      statusCode: 0,
      headers: {},
      writeHead(code, headers) { this.statusCode = code; this.headers = headers ?? {}; },
      setHeader(k, v) { this.headers[k] = v; },
      end(chunk) {
        if (chunk) chunks.push(Buffer.from(chunk));
        const text = Buffer.concat(chunks).toString('utf8');
        let json;
        try { json = JSON.parse(text); } catch { json = undefined; }
        resolve({ status: this.statusCode, headers: this.headers, text, json });
      },
    };
    route.handler(req, res);
    if (body !== undefined) {
      req.emit('data', Buffer.from(JSON.stringify(body)));
      req.emit('end');
    } else {
      req.emit('end');
    }
  });
}

const projection = await callRoute('/lanes/projection');
check(projection.status === 200, `projection returned ${projection.status}`);
check(typeof projection.json === 'object' && projection.json !== null, `projection body was not JSON: ${projection.text.slice(0, 160)}`);
check(JSON.stringify(projection.json).includes('review-e2e'), 'projection does not carry the task');

const search = await callRoute('/lanes/search', { url: '/lanes/search?q=review&scope=all' });
check(search.status === 200, `search returned ${search.status}`);
check(search.json?.ok === true, `search route failed: ${search.json?.message ?? search.text.slice(0, 120)}`);
check(JSON.stringify(search.json).includes('review-e2e'), 'the search route found nothing for a task that exists');

const preview = await callRoute('/lanes/section');
check(preview.status === 200, `section preview returned ${preview.status}`);
check(preview.json?.ok === true && typeof preview.json.text === 'string', 'the section preview has no text');

const ics = await callRoute('/lanes/ics');
check(ics.status === 200, `ics returned ${ics.status}`);
check(ics.text.includes('BEGIN:VCALENDAR'), 'the ics route did not produce a calendar');

const backup = await callRoute('/lanes/backup', { method: 'POST' });
check(backup.status === 200, `backup returned ${backup.status}`);
check(backup.json?.ok === true, `backup failed: ${backup.json?.message ?? ''}`);

rmSync(fixture, { recursive: true, force: true });

if (problems.length) {
  console.log('PROBLEMS:');
  for (const p of problems) console.log('  - ' + p);
  process.exitCode = 1;
} else {
  // Tests print nothing on success; test/all.mjs reports the aggregate.
}
