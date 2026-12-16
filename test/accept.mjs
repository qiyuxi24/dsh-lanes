import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { completeBody, createCompleteHandler } from '../lib/adapters/routes/records.js';

const fixture = mkdtempSync(join(tmpdir(), 'todo-accept-'));
try {
  const base = join(fixture, '_todo');
  mkdirSync(join(base, 'tasks'), { recursive: true });
  mkdirSync(join(base, 'archived'), { recursive: true });
  writeFileSync(
    join(base, 'tasks.md'),
    '# Tasks\n\n- [review] **ship** — Ship it → [详情](tasks/ship.md)\n- [todo] **later** — Later work → [详情](tasks/later.md)\n',
  );
  writeFileSync(join(base, 'todo.md'), '# Queue\n\n- [review] ship\n- [todo] later\n');
  for (const [slug, status, files] of [
    ['ship', 'review', ['lib/ship.js']],
    ['later', 'todo', []],
  ]) {
    const front = [`---`, `slug: "${slug}"`, `status: "${status}"`];
    if (files.length > 0) front.push(`files: [${files.map((file) => JSON.stringify(file)).join(', ')}]`);
    front.push('---', '', '## Progress', '');
    writeFileSync(join(base, 'tasks', `${slug}.md`), front.join('\n'));
  }

  // No root resolved -> unbound, and nothing is touched.
  assert.deepEqual(completeBody(undefined, { slug: 'ship' }), { ok: false, kind: 'unbound' });
  assert.equal(completeBody(fixture, { slug: '../etc' }).kind, 'invalid');
  assert.equal(completeBody(fixture, { slug: 'nope' }).kind, 'missing');
  assert.equal(existsSync(join(base, 'tasks', 'ship.md')), true);

  // Only a review task can be accepted; a todo task is refused and left alone.
  const refused = completeBody(fixture, { slug: 'later' });
  assert.equal(refused.ok, false);
  assert.equal(refused.kind, 'not-review');
  assert.equal(existsSync(join(base, 'tasks', 'later.md')), true);

  // A closure without the owner's words is refused, and the task stays put:
  // this is the difference between a sign-off and a click.
  const unsigned = completeBody(fixture, { slug: 'ship' });
  assert.equal(unsigned.ok, false);
  assert.equal(unsigned.kind, 'unsigned');
  assert.match(unsigned.message, /evidence and signoff missing/);
  assert.equal(existsSync(join(base, 'tasks', 'ship.md')), true);

  assert.equal(completeBody(fixture, { slug: 'ship', evidence: 'ran the suite' }).kind, 'unsigned');
  assert.equal(completeBody(fixture, { slug: 'ship', signoff: 'ship it' }).kind, 'unsigned');
  // Whitespace is not a signature either.
  assert.equal(completeBody(fixture, { slug: 'ship', evidence: '   ', signoff: '  ' }).kind, 'unsigned');

  const done = completeBody(fixture, { slug: 'ship', evidence: 'ran the suite, 63/63', signoff: 'ok, ship it' });
  assert.equal(done.ok, true);
  assert.equal(done.kind, 'completed');
  assert.equal(existsSync(join(base, 'tasks', 'ship.md')), false);
  const archived = readFileSync(join(base, 'archived', 'ship.md'), 'utf8');
  assert.match(archived, /## Delivery record/);
  // The record carries what the owner typed, verbatim — not a stamp the plugin
  // wrote for itself.
  assert.match(archived, /Sign-off: ok, ship it/);
  assert.match(archived, /Evidence: ran the suite, 63\/63/);
  assert.equal(/accepted from the ledger panel at/.test(archived), false);
  assert.match(archived, /`lib\/ship\.js`/);

  const queue = readFileSync(join(base, 'todo.md'), 'utf8');
  assert.equal(queue.includes('ship'), false);
  assert.equal(queue.includes('later'), true);

  // Accepting twice is refused: the task is gone from the active ledger.
  assert.equal(completeBody(fixture, { slug: 'ship', evidence: 'e', signoff: 's' }).ok, false);

  const calls = [];
  const handler = createCompleteHandler({ rootFor: () => fixture });
  const response = () => {
    const record = { status: 0, body: '' };
    calls.push(record);
    return {
      writeHead(status) {
        record.status = status;
      },
      end(page) {
        record.body = page;
      },
    };
  };

  // No slug at all is a plain invalid request.
  handler({ method: 'GET', url: '/lanes/complete' }, response());
  assert.equal(calls[0].status, 400);
  assert.equal(JSON.parse(calls[0].body).kind, 'invalid');

  // A review-less task over the query string is refused with 400.
  let handlers = {};
  const request = {
    method: 'GET',
    url: '/lanes/complete?slug=later',
    on(event, listener) {
      handlers[event] = listener;
      return request;
    },
  };
  handler(request, response());
  handlers.end();
  assert.equal(calls[1].status, 400);
  assert.equal(JSON.parse(calls[1].body).kind, 'not-review');

  // An unparseable body is invalid, not a crash.
  handlers = {};
  const bad = {
    method: 'POST',
    url: '/lanes/complete',
    on(event, listener) {
      handlers[event] = listener;
      return bad;
    },
  };
  handler(bad, response());
  handlers.data(Buffer.from('{not json'));
  handlers.end();
  assert.equal(calls[2].status, 400);
  assert.equal(JSON.parse(calls[2].body).kind, 'invalid');

  // A panel POST without the owner's words is refused over the wire too, so the
  // route cannot be closed by a client that skips the form.
  handlers = {};
  const bare = {
    method: 'POST',
    url: '/lanes/complete',
    on(event, listener) {
      handlers[event] = listener;
      return bare;
    },
  };
  handler(bare, response());
  handlers.data(Buffer.from(JSON.stringify({ slug: 'later' })));
  handlers.end();
  assert.equal(calls[3].status, 400);
  assert.equal(JSON.parse(calls[3].body).kind, 'not-review');

  // ...and a signed POST on a review task archives it with the typed lines.
  writeFileSync(
    join(base, 'tasks', 'ship2.md'),
    ['---', 'slug: "ship2"', 'status: "review"', '---', '', '## Progress', ''].join('\n'),
  );
  writeFileSync(
    join(base, 'tasks.md'),
    '# Tasks\n\n- [review] **ship2** — Ship it → [详情](tasks/ship2.md)\n- [todo] **later** — Later work → [详情](tasks/later.md)\n',
  );
  handlers = {};
  const signed = {
    method: 'POST',
    url: '/lanes/complete',
    on(event, listener) {
      handlers[event] = listener;
      return signed;
    },
  };
  handler(signed, response());
  handlers.data(Buffer.from(JSON.stringify({ slug: 'ship2', evidence: 'clicked through the panel', signoff: 'fine by me' })));
  handlers.end();
  assert.equal(calls[4].status, 200);
  assert.equal(JSON.parse(calls[4].body).ok, true);
  const signedRecord = readFileSync(join(base, 'archived', 'ship2.md'), 'utf8');
  assert.match(signedRecord, /Sign-off: fine by me/);
  assert.match(signedRecord, /Evidence: clicked through the panel/);

  console.log('accept: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
