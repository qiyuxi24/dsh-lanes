import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cmdRestore, readArchived } from '../lib/state/archive.js';
import { cmdAccept, cmdAcceptDrop } from '../lib/state/completion.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { readTask } from '../lib/primitives/task-io.js';
import { cmdAdd } from '../lib/state/task-repo.js';

// "Undo a close": an archived record moves back onto the active board, the
// delivery record is stripped, and the status is restored sensibly (review for
// a completion, todo for a drop). This is the data-safety path behind the
// panel's Undo archive button.
const root = mkdtempSync(join(tmpdir(), 'lanes-restore-'));
try {
  const L = layout(root);
  const closure = (slug) => ({ slug, evidence: 'tests green', signoff: 'ship it', confirmedBy: 'human' });

  // A completed task comes back to review, without the delivery record.
  cmdAdd(L, { slug: 'done-one', title: 'Done one', line: 'graded' });
  cmdAccept(L, closure('done-one'));
  assert.equal(readTask(L, 'done-one'), null, 'accept archives the task');
  assert.ok(readArchived(L, 'done-one'), 'the archived record exists');
  cmdRestore(L, { slug: 'done-one' });
  const back = readTask(L, 'done-one');
  assert.ok(back, 'restore puts the task back on the board');
  assert.equal(back.meta.status, 'review', 'a completion restores to review');
  assert.equal(back.meta.archived, undefined, 'the archived date is cleared');
  assert.equal(readArchived(L, 'done-one'), null, 'the archived copy is gone');
  assert.doesNotMatch(readFileSync(back.path, 'utf8'), /## Delivery/, 'the delivery record is stripped');

  // A dropped task comes back as todo, and an explicit state is honoured.
  cmdAdd(L, { slug: 'dropped-one', title: 'Dropped one' });
  cmdAcceptDrop(L, { slug: 'dropped-one', reason: 'changed my mind', evidence: 'n/a', signoff: 'owner dropped' });
  cmdRestore(L, { slug: 'dropped-one' });
  assert.equal(readTask(L, 'dropped-one').meta.status, 'todo', 'a drop restores to todo');

  cmdAdd(L, { slug: 'pinned', title: 'Pinned' });
  cmdAccept(L, closure('pinned'));
  cmdRestore(L, { slug: 'pinned', state: 'doing' });
  assert.equal(readTask(L, 'pinned').meta.status, 'doing', 'an explicit state wins');

  // Guards.
  assert.throws(() => cmdRestore(L, { slug: 'nope' }), /No archived or removed task/);
  cmdAdd(L, { slug: 'taken', title: 'Taken' });
  cmdAccept(L, closure('taken'));
  // cmdAdd refuses a slug whose archive still exists, so a live collision can
  // only come from a file written out of band; simulate that here.
  writeFileSync(join(L.tasks, 'taken.md'), '---\nslug: "taken"\nstatus: "todo"\n---\n', 'utf8');
  assert.throws(() => cmdRestore(L, { slug: 'taken' }), /already uses this slug/);

  // The active queue and index carry the restored task again.
  const queue = readFileSync(L.queue, 'utf8');
  assert.match(queue, /\[review\] done-one/, 'the restored task is back in the queue');
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log('restore: ok');
