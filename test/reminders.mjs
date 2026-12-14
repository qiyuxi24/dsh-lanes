import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import {
  buildReminderText,
  markAnnounced,
  readReminderState,
  reminderCandidates,
  selectUnannounced,
  writeReminderState,
} from '../lib/domain/reminders.js';
import { buildToastScript } from '../lib/domain/notify-win.js';

// The reminder selector is pure; the toast script is pure. Neither test fires a
// real notification (that would be a side effect on the developer's desktop).
const today = '2026-12-06';
const task = (slug, deadline, extra = {}) => ({ meta: { slug, title: slug.toUpperCase(), deadline, status: 'todo', ...extra } });

const candidates = reminderCandidates(
  [
    task('over', '2026-12-04'),
    task('today', '2026-12-06'),
    task('soon', '2026-12-09'),
    task('far', '2026-12-30'),
    task('none'),
    task('gone', '2026-12-06', { status: 'archived' }),
  ],
  { alarmDays: 7, today },
);
assert.deepEqual(candidates.map((c) => c.slug), ['over', 'today', 'soon'], 'only in-window active tasks, most urgent first');
assert.deepEqual(candidates.map((c) => c.daysLeft), [-2, 0, 3], 'daysLeft must be signed');

assert.match(buildReminderText({ title: 'Write report', slug: 'r', daysLeft: -2 }).title, /Overdue/);
assert.match(buildReminderText({ title: 'X', slug: 'x', daysLeft: 0 }).title, /Due today/);
assert.match(buildReminderText({ title: 'X', slug: 'x', daysLeft: 1 }).title, /Due tomorrow/);
assert.match(buildReminderText({ title: 'X', slug: 'x', daysLeft: 3, deadline: '2026-12-09' }).title, /Due in 3 days/);

// Announce once per day per countdown value.
const state = { over: { day: today, daysLeft: -2 } };
const due = selectUnannounced(candidates, state, { today, limit: 5 });
assert.deepEqual(due.map((c) => c.slug), ['today', 'soon'], 'an already-announced task is skipped');
const changed = selectUnannounced([{ slug: 'over', title: 'o', daysLeft: -3 }], state, { today });
assert.deepEqual(changed.map((c) => c.slug), ['over'], 'a changed countdown is announced again');
const capped = selectUnannounced(candidates, {}, { today, limit: 1 });
assert.equal(capped.length, 1, 'the per-tick cap is honoured');

const marked = markAnnounced(state, due, { today });
assert.deepEqual(marked.over, { day: today, daysLeft: -2 });
assert.deepEqual(marked.today, { day: today, daysLeft: 0 });
const pruned = markAnnounced({ old: { day: '2026-01-01', daysLeft: 5 } }, [], { today });
assert.equal(pruned.old, undefined, 'stale entries are pruned');

const root = mkdtempSync(join(tmpdir(), 'lanes-rem-'));
try {
  const L = layout(root);
  ensureLayout(L, { scaffold: true });
  assert.deepEqual(readReminderState(L), {}, 'a missing state file reads as empty');
  writeReminderState(L, marked);
  assert.deepEqual(readReminderState(L), marked, 'state round-trips through context/reminders.json');
} finally {
  rmSync(root, { recursive: true, force: true });
}

// The toast script must survive quotes and newlines without breaking the command.
const script = buildToastScript("Cook's run", 'line one\nline two');
assert.match(script, /Windows\.UI\.Notifications\.ToastNotificationManager/, 'the toast script must use the WinRT API');
assert.match(script, /CreateToastNotifier\('Microsoft\.PowerShell'\)/, 'powershell.exe is the toast app id');
assert.ok(script.includes("Cook''s"), 'single quotes are doubled for PowerShell');
assert.ok(!script.includes('line one\nline two'), 'a newline in the body is collapsed so it cannot split the literal');
assert.ok(script.includes('line one line two'), 'the body is preserved with the newline folded to a space');

console.log('reminders: ok');
