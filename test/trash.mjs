import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { archiveBody } from '../lib/adapters/routes/records.js';
import { sectionText } from '../lib/foundation/format.js';
import { readLog } from '../lib/primitives/log.js';
import { cmdRestore, listTrash } from '../lib/state/archive.js';
import { cmdAccept } from '../lib/state/completion.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import { cmdDoctor, taskDetail } from '../lib/state/snapshot.js';
import { readTask } from '../lib/primitives/task-io.js';
import { cmdAdd, cmdRemove } from '../lib/state/task-repo.js';

// `todo_remove` used to unlink the file: the one irreversible path in a ledger
// whose panel model is "everything is recoverable". It now moves the entry to
// `trash/` with the reason, and `todo_restore` puts it back.
const fixture = mkdtempSync(join(tmpdir(), 'lanes-trash-'));
const L = layout(fixture);

try {
  ensureLayout(L, { scaffold: true, lang: 'en' });
  cmdAdd(L, { slug: 'typo-task', title: 'Typo task', line: 'main', deadline: '2026-12-20', language: 'en' });
  cmdAdd(L, { slug: 'closed-task', title: 'Closed task', line: 'main', language: 'en' });
  cmdAccept(L, { slug: 'closed-task', evidence: 'done', signoff: 'owner said so', files: [] });

  const removed = cmdRemove(L, { slug: 'typo-task', reason: 'created by mistake' });
  assert.match(removed, /trash/);
  assert.match(removed, /Recoverable/);
  assert.equal(existsSync(join(L.tasks, 'typo-task.md')), false);
  assert.equal(existsSync(join(L.trash, 'typo-task.md')), true);
  assert.doesNotMatch(readFileSync(L.index, 'utf8'), /typo-task/);
  assert.doesNotMatch(readFileSync(L.queue, 'utf8'), /typo-task/);
  // The reason travels with the file, so the trash entry explains itself.
  const trashed = readFileSync(join(L.trash, 'typo-task.md'), 'utf8');
  assert.match(trashed, /## Removal/);
  assert.match(sectionText(trashed, 'removal'), /created by mistake/);

  // A removed entry is not a ledger inconsistency.
  const doctor = cmdDoctor(L);
  assert.equal(doctor.errors.length, 0, doctor.errors.join('; '));

  // Restore brings it back as `todo`, without the removal note.
  const restored = cmdRestore(L, { slug: 'typo-task' });
  assert.match(restored, /\[todo\]/);
  const back = readTask(L, 'typo-task');
  assert.equal(back.meta.status, 'todo');
  assert.equal(back.meta.deadline, '2026-12-20');
  assert.equal(sectionText(back.body, 'removal').trim(), '');
  assert.equal(existsSync(join(L.trash, 'typo-task.md')), false);
  assert.match(readFileSync(L.index, 'utf8'), /typo-task/);

  // An archived record can be removed too, and comes back as an active task.
  cmdRemove(L, { slug: 'closed-task', reason: 'the closure was a mistake' });
  assert.equal(existsSync(join(L.archived, 'closed-task.md')), false);
  assert.equal(existsSync(join(L.trash, 'closed-task.archived.md')), true);
  const listed = listTrash(L);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].slug, 'closed-task');
  assert.equal(listed[0].was, 'archived');
  assert.equal(listed[0].reason, 'the closure was a mistake');
  cmdRestore(L, { slug: 'closed-task', state: 'review' });
  assert.equal(readTask(L, 'closed-task').meta.status, 'review');
  assert.equal(sectionText(readTask(L, 'closed-task').body, 'delivery').trim(), '');

  // Guards: a live slug blocks a restore, and an unknown slug is refused.
  cmdAdd(L, { slug: 'live-one', title: 'Live one', line: 'main', language: 'en' });
  cmdRemove(L, { slug: 'live-one', reason: 'probe' });
  cmdAdd(L, { slug: 'live-one', title: 'Live one again', line: 'main', language: 'en' });
  assert.throws(() => cmdRestore(L, { slug: 'live-one' }), /already uses this slug/);
  assert.throws(() => cmdRestore(L, { slug: 'never-existed' }), /No archived or removed task/);
  assert.throws(() => cmdRemove(L, { slug: 'never-existed', reason: 'probe' }), /Task not found/);

  // The panel's History reads the same list.
  const body = archiveBody(fixture);
  assert.equal(body.ok, true, body.message);
  assert.ok(Array.isArray(body.trash));
  assert.ok(body.trash.some((item) => item.slug === 'live-one'));

  // Every step is in the log.
  const log = readLog(L).map((entry) => entry.text);
  assert.ok(log.some((text) => /^todo_remove typo-task/.test(text)));
  assert.ok(log.some((text) => /^todo_restore typo-task/.test(text)));

  // taskDetail of a removed entry is simply absent, not a crash.
  assert.equal(taskDetail(L, 'live-one').slug, 'live-one');

  console.log('trash: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
