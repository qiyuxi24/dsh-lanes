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

// --- quick add (one-line capture from anywhere in the panel) --------------
assert.match(source, /'data-lanes-quick-open': ''/, 'the toolbar needs a quick-add entry');
assert.match(source, /'data-lanes-quick-input': ''/, 'quick add needs its single input');
assert.match(source, /'data-lanes-quick-save': ''/, 'quick add needs a submit control');
assert.match(source, /function parseQuickAdd/, 'the tiny lane/deadline/effort DSL must be parsed');
assert.match(source, /fetch\(CREATE_ROUTE/, 'quick add must reuse the create route, not write directly');
assert.match(source, /event\.ctrlKey \|\| event\.metaKey/, 'quick add must open on Ctrl/Cmd+K');
for (const key of ['quickAdd', 'quickAddTitle', 'quickAddPlaceholder', 'quickAddHint', 'quickAddSave', 'quickAddCancel', 'quickAddFailed', 'quickAddNeedTitle']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

// --- single-level undo: restore an archived record -----------------------
assert.match(source, /'data-lanes-archive-restore': item\.slug/, 'history rows need an undo-archive action');
assert.match(source, /fetch\('\/lanes\/task-restore'/, 'restore must POST to /lanes/task-restore');
for (const key of ['historyRestore', 'historyRestored', 'historyRestoreFailed']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

// --- archive full-text search --------------------------------------------
assert.match(source, /'data-lanes-archive-search': ''/, 'History needs a body-search box');
assert.match(source, /fetch\(`\/lanes\/search\?scope=archived/, 'history search must read /lanes/search scoped to the archive');
assert.match(source, /'data-lanes-search-hit': hit\.slug/, 'search results need a stable hook');
for (const key of ['historySearch']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

// --- task templates in the create editor ---------------------------------
assert.match(source, /'data-lanes-template-select': ''/, 'the create form needs a template picker');
assert.match(source, /fetch\(`\/lanes\/templates\?lang=/, 'the picker must read /lanes/templates');
for (const key of ['editorTemplate']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

// --- drag a deadline dot to reschedule -----------------------------------
assert.match(source, /'data-lanes-drag-task': task\.slug/, 'deadline dots must be draggable');
assert.match(source, /onReschedule: reschedule/, 'the calendar must receive the reschedule callback');
assert.match(source, /const reschedule = React\.useCallback/, 'the panel needs a reschedule handler');
assert.match(source, /meta: \{ deadline \}/, 'reschedule must send a deadline to the task route');
for (const key of ['rescheduleHint', 'rescheduleFailed']) {
  const count = (source.match(new RegExp(`\\b${key}:`, 'g')) || []).length;
  assert.ok(count >= 2, `i18n key ${key} is missing from a dictionary (found ${count})`);
}

console.log('panel-ux: ok');
