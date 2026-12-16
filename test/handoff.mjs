import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readProjection } from '../lib/state/projection.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import { snapshot, taskDetail } from '../lib/state/snapshot.js';
import { readLog } from '../lib/primitives/log.js';
import { cmdAdd, cmdStatus } from '../lib/state/task-repo.js';
import { completeBody } from '../lib/adapters/routes/records.js';
import { saveTaskBody } from '../lib/adapters/routes/tasks.js';

// The handoff contract: a task in `review` carries what the owner has to accept,
// and writes made in the panel (never through the agent's tools) leave a marked
// trace the snapshot reports. Both are what stops a sign-off from being blind
// and stops the agent from working against what the owner just did.
const fixture = mkdtempSync(join(tmpdir(), 'lanes-handoff-'));
const L = layout(fixture);

try {
  ensureLayout(L, { scaffold: true, lang: 'en' });
  cmdAdd(L, { slug: 'ship-docs', title: 'Ship the docs', line: 'main', deadline: '2026-12-20', language: 'en' });

  // Review without a request is flagged in the snapshot instead of passing silently.
  cmdStatus(L, { slug: 'ship-docs', state: 'review' });
  let snap = snapshot(L, { alarm: false });
  assert.match(snap, /Awaiting review \(1\)/);
  assert.match(snap, /\[no review request/);

  // With a request the flag clears, the section lands in the file, and both the
  // task detail and the projection carry it for the panel.
  cmdStatus(L, { slug: 'ship-docs', state: 'review', reviewRequest: 'Read docs/panel.md; check the three views render.' });
  snap = snapshot(L, { alarm: false });
  assert.doesNotMatch(snap, /\[no review request/);
  assert.match(readFileSync(join(L.tasks, 'ship-docs.md'), 'utf8'), /## Review request/);
  assert.match(taskDetail(L, 'ship-docs').sections.review, /Read docs\/panel\.md/);
  const projected = readProjection(fixture).tasks.find((task) => task.slug === 'ship-docs');
  assert.match(projected.reviewRequest, /Read docs\/panel\.md/);

  // A level-2 heading cannot be smuggled in through the request.
  assert.throws(() => cmdStatus(L, { slug: 'ship-docs', state: 'review', reviewRequest: '## injected' }), /heading/);

  // A panel save leaves its own marked log entry.
  assert.equal(saveTaskBody(fixture, { slug: 'ship-docs', meta: { judge: 'owner' } }).ok, true);
  assert.ok(readLog(L).some((entry) => /^panel: saved ship-docs/.test(entry.text)));
  assert.match(snapshot(L, { alarm: false }), /\[Owner actions in the panel since your last ledger write\] 1/);

  // The block is scoped to "since your last ledger write": one agent write after
  // the panel action hides it again.
  cmdStatus(L, { slug: 'ship-docs', state: 'review' });
  assert.doesNotMatch(snapshot(L, { alarm: false }), /\[Owner actions in the panel/);

  // A later panel action shows up again, and accepting from the panel archives
  // the task with its own trace.
  assert.equal(saveTaskBody(fixture, { slug: 'ship-docs', meta: { judge: 'owner again' } }).ok, true);
  assert.match(snapshot(L, { alarm: false }), /\[Owner actions in the panel since your last ledger write\] 1/);
  const done = completeBody(fixture, { slug: 'ship-docs', evidence: 'read the docs diff', signoff: 'ok, good' });
  assert.equal(done.ok, true, done.message);
  assert.ok(readLog(L).some((entry) => /^panel: accepted ship-docs/.test(entry.text)));

  // A task that is not in review still refuses the panel accept.
  cmdAdd(L, { slug: 'later', title: 'Later', line: 'main', language: 'en' });
  assert.equal(completeBody(fixture, { slug: 'later' }).ok, false);

  // Ownership: the prompt rule makes another session's entry read-only, and that
  // rule was unenforceable while nothing showed whose entry it is.
  cmdAdd(L, { slug: 'theirs', title: 'Theirs', line: 'main', sourceSession: 'session-other', language: 'en' });
  cmdStatus(L, { slug: 'theirs', state: 'doing' });
  assert.match(snapshot(L, { alarm: false, sessionId: 'session-mine' }), /theirs[^\n]*\[other session\]/);
  assert.doesNotMatch(snapshot(L, { alarm: false, sessionId: 'session-other' }), /\[other session\]/);
  // With no session id the plugin cannot tell whose it is, so it says so instead of
  // guessing "other" — the agent then treats it as read-only until the user says
  // otherwise.
  assert.match(snapshot(L, { alarm: false }), /theirs[^\n]*\[bound to a session\]/);

  console.log('handoff: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
