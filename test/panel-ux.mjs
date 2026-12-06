import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Static guard for two product-surface additions that no pure harness drives:
// the first-run "create ledger" path (absent state → /lanes/init) and the
// search + status filter on the list views. Behaviour is exercised indirectly
// by tabs.mjs (which still renders the board and matrix unchanged at the
// default filter), so here we only pin the wiring that would silently rot.
const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

// --- first run ------------------------------------------------------------
assert.match(source, /'data-lanes-ledger-create': ''/, 'the empty-ledger state needs a create button');
assert.match(source, /fetch\('\/lanes\/init'/, 'the create button must POST to /lanes/init');
assert.match(source, /data\?\.kind === 'absent'/, 'the create button must only appear for an absent ledger');

// --- search + status filter ----------------------------------------------
assert.match(source, /'data-lanes-search': ''/, 'the list views need a search box');
assert.match(source, /'data-lanes-filter': status/, 'the list views need status filter chips');
assert.match(source, /view !== 'board' && view !== 'matrix'/, 'the filter row belongs to the board and matrix views');
assert.match(source, /MatrixView, \{ tasks: filteredTasks/, 'the matrix must read the filtered list');
assert.match(source, /tasks: filteredTasks\.filter\(/, 'the board sections must read the filtered list');
assert.match(source, /translate\('noMatch'\)/, 'an empty result needs its own message');

// --- both written languages carry every new label ------------------------
for (const key of ['createLedger', 'createLedgerHint', 'creatingLedger', 'createLedgerFailed', 'searchPlaceholder', 'filterAll', 'noMatch']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

// --- history (archived records) ------------------------------------------
assert.match(source, /'data-lanes-archive-open': ''/, 'the toolbar needs a history entry');
assert.match(source, /fetch\('\/lanes\/archive'/, 'the history view must read /lanes/archive');
assert.match(source, /'data-lanes-archive-row'/, 'history rows need a stable hook');

// --- drop is a soft archive with a confirmation --------------------------
assert.match(source, /'data-lanes-task-drop': ''/, 'the board needs a drop action');
assert.match(source, /'data-lanes-drop-confirm': ''/, 'drop must ask for confirmation first');
assert.match(source, /fetch\('\/lanes\/task-drop'/, 'drop must POST to /lanes/task-drop');

// --- data safety: export + backup in the settings data tab ---------------
assert.match(source, /'data-lanes-export': ''/, 'settings data needs an export button');
assert.match(source, /fetch\('\/lanes\/export'/, 'export must read /lanes/export');
assert.match(source, /'data-lanes-backup': ''/, 'settings data needs a backup button');
assert.match(source, /fetch\('\/lanes\/backup'/, 'backup must POST to /lanes/backup');
for (const key of ['history', 'historyTitle', 'dropTask', 'dropConfirm', 'exportData', 'backupNow']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

// --- prompt preview in the settings behavior tab -------------------------
assert.match(source, /'data-lanes-preview-open': ''/, 'the behavior tab needs a preview button');
assert.match(source, /fetch\('\/lanes\/section'/, 'preview must read /lanes/section');
assert.match(source, /'data-lanes-preview-text': ''/, 'preview output needs a stable hook');
for (const key of ['settingsPreview', 'settingsPreviewHint', 'previewSnapshot', 'previewLoading', 'previewFailed', 'previewDisabled']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

// --- repeat rule in the task editor --------------------------------------
assert.match(source, /select\('repeat', 'editorRepeat'/, 'the editor needs a repeat selector');
for (const key of ['editorRepeat']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

console.log('panel-ux: ok');
