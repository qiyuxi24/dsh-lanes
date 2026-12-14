import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alarmAcked, cmdAlarmAck, readAlarmAcks } from '../lib/domain/alarm.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import { readLog } from '../lib/primitives/log.js';
import { snapshot } from '../lib/state/snapshot.js';
import { cmdAdd, cmdStatus } from '../lib/state/task-repo.js';

// The alarm has to be raisable *and* stoppable: the prompt rule told the agent to
// raise a [Deadline board] every turn and gave it no way to honour "stop reminding
// me". An acknowledgement is ledger state, so the silence survives a new session.
const fixture = mkdtempSync(join(tmpdir(), 'lanes-alarm-'));
const L = layout(fixture);
const overdue = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
const soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

try {
  ensureLayout(L, { scaffold: true, lang: 'en' });
  cmdAdd(L, { slug: 'late-report', title: 'Late report', line: 'main', deadline: overdue, language: 'en' });
  cmdAdd(L, { slug: 'soon-report', title: 'Soon report', line: 'main', deadline: soon, language: 'en' });
  cmdStatus(L, { slug: 'late-report', state: 'doing' });

  const before = snapshot(L, { alarm: true, alarmDays: 7 });
  assert.match(before, /\[Deadline board\] ⚠ 1 overdue/);
  assert.match(before, /late-report/);
  assert.match(before, /soon-report/);

  // One slug: the other task keeps alarming. (The slug still shows up in "In
  // progress" and in the log — only the board must drop it.)
  const one = cmdAlarmAck(L, { slug: 'late-report', days: 1 });
  assert.deepEqual(one.acked, ['late-report']);
  assert.equal(alarmAcked(readAlarmAcks(L), 'late-report'), true);
  const afterOne = snapshot(L, { alarm: true, alarmDays: 7 });
  const boardOne = afterOne.slice(afterOne.indexOf('[Deadline board]'), afterOne.indexOf('In progress:'));
  assert.doesNotMatch(boardOne, /late-report/);
  assert.match(boardOne, /soon-report/);

  // "all" silences everything currently inside the window, and the board goes away
  // entirely, so the prompt rule stops firing.
  cmdAlarmAck(L, { slug: 'all', days: 3 });
  assert.doesNotMatch(snapshot(L, { alarm: true, alarmDays: 7 }), /\[Deadline board\]/);

  // An expired acknowledgement lets the task alarm again.
  const expired = { ...readAlarmAcks(L) };
  for (const slug of Object.keys(expired)) expired[slug] = '2000-01-01';
  const { writeAlarmAcks } = await import('../lib/domain/alarm.js');
  writeAlarmAcks(L, expired);
  assert.match(snapshot(L, { alarm: true, alarmDays: 7 }), /\[Deadline board\]/);

  // The acknowledgement is a ledger write like any other, so it is in the log.
  assert.ok(readLog(L).some((entry) => /^todo_alarm ack late-report/.test(entry.text)));

  // A missing slug is refused rather than silently writing state for nothing.
  assert.throws(() => cmdAlarmAck(L, { slug: 'no-such-task' }), /Task not found/);
  assert.throws(() => cmdAlarmAck(L, { slug: '../escape' }), /invalid task slug/);

  console.log('alarm: ok');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
