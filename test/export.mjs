import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { listArchived, readArchived } from '../lib/state/archive.js';
import { cmdAccept } from '../lib/state/completion.js';
import { backupLedger, exportBundle } from '../lib/state/export.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import { cmdAdd, cmdStatus } from '../lib/state/task-repo.js';
import { archiveBody, dropBody, exportBody } from '../lib/adapters/routes/records.js';

// History (archived records), the JSON export and the one-click backup are the
// data-safety surfaces added on top of the board. They are read-only except for
// backup, and the drop path must archive (recoverable) rather than delete.
const root = mkdtempSync(join(tmpdir(), 'lanes-export-'));
try {
  const L = layout(root);
  ensureLayout(L, { scaffold: true });

  cmdAdd(L, { slug: 'one', title: 'First', line: 'graded' });
  cmdStatus(L, { slug: 'one', state: 'review' });
  cmdAccept(L, { slug: 'one', evidence: 'tests green', signoff: 'ship it', files: [] });

  const items = listArchived(L);
  assert.equal(items.length, 1, 'the archived task must be listed');
  assert.equal(items[0].slug, 'one');
  assert.equal(items[0].evidence, 'tests green', 'the delivery evidence must survive into the list');
  assert.equal(items[0].signoff, 'ship it', 'the delivery sign-off must survive into the list');
  assert.equal(items[0].outcome, 'completed');
  assert.ok(items[0].archived, 'the archived date must be present');

  const record = readArchived(L, 'one');
  assert.ok(record, 'the archived record must be readable');
  assert.equal(record.meta.status, 'archived');
  assert.equal(readArchived(L, 'missing'), null, 'a missing archived record is null, not a throw');

  const listed = archiveBody(root);
  assert.equal(listed.ok, true);
  assert.equal(listed.kind, 'archive');
  assert.equal(listed.items.length, 1);

  const bundle = exportBundle(L);
  assert.equal(bundle.kind, 'export');
  assert.ok(bundle.files['_todo/tasks.md'], 'the export must contain the index');
  assert.ok(Object.keys(bundle.files).length >= 4, 'the export must contain the ledger files');
  assert.equal(exportBody(root).ok, true);

  const backup = backupLedger(L);
  assert.ok(existsSync(backup.path), 'the backup file must be written');
  const parsed = JSON.parse(readFileSync(backup.path, 'utf8'));
  assert.ok(parsed.files['_todo/tasks.md'], 'the backup must be a full bundle');

  cmdAdd(L, { slug: 'two', title: 'Second', line: 'main' });
  const dropped = dropBody(root, { slug: 'two' });
  assert.equal(dropped.ok, true);
  assert.equal(dropped.kind, 'dropped');
  const after = listArchived(L).find((item) => item.slug === 'two');
  assert.ok(after, 'a dropped task must be recoverable from the archive, not deleted');
  assert.match(after.outcome, /^dropped/);
  assert.equal(dropBody(root, { slug: 'nope' }).kind, 'missing');

  console.log('export: ok');
} finally {
  rmSync(root, { recursive: true, force: true });
}
