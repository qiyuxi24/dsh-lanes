import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import { snapshot } from '../lib/state/snapshot.js';
import { cmdAdd, cmdStatus } from '../lib/state/task-repo.js';

// Three write-class operations is only ledger drift when the ledger has something
// in progress. Counting them on their own nagged on turns that only edited files
// and had nothing to keep in sync, which is how the warning stopped being read.
const fixture = mkdtempSync(join(tmpdir(), 'lanes-accounting-'));
const L = layout(fixture);
const stats = { hasTodoWrite: true, lastTodoName: 'todo_note', lastTodoTime: Date.now() - 1000, callsSince: 6, writesSince: 4 };

try {
  ensureLayout(L, { scaffold: true, lang: 'en' });
  cmdAdd(L, { slug: 'queued', title: 'Queued', line: 'main', language: 'en' });

  // Nothing in progress: no warning, whatever the write count is.
  const idle = snapshot(L, { stats, alarm: false });
  assert.match(idle, /4 of them write-class/);
  assert.doesNotMatch(idle, /⚠/);

  // Something in progress: the warning names it.
  cmdStatus(L, { slug: 'queued', state: 'doing' });
  const busy = snapshot(L, { stats, alarm: false });
  assert.match(busy, /⚠ 4 write-class operations since the last ledger write while queued is in progress/);

  // Below the threshold it stays quiet even with work in progress.
  assert.doesNotMatch(snapshot(L, { stats: { ...stats, writesSince: 2 }, alarm: false }), /⚠/);

  console.log('accounting: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
