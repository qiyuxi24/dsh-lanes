/**
 * Deadline-alarm acknowledgements — plugin-owned state, like `reminders.json`.
 *
 * The prompt rule says the agent must raise a `[Deadline board]` in its reply,
 * and nothing told it how to stop. An acknowledged task drops out of the board
 * until its `until` day passes, so "stop reminding me about X" is a ledger fact
 * rather than a promise the agent has to remember.
 *
 * Extracted from the old writer: this owns one small file of its own and nothing
 * above it imports back down.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_BEHAVIOR } from '../foundation/defaults.js';
import { DAY_RE, localDay } from '../primitives/dates.js';
import { appendLog } from '../primitives/log.js';
import { activeTasks, readTask } from '../primitives/task-io.js';
import { reminderCandidates } from './reminders.js';
import { validSlug } from '../foundation/slug.js';

const ALARM_FILE = 'alarm.json';

export function readAlarmAcks(L) {
  try {
    const raw = JSON.parse(readFileSync(join(L.context, ALARM_FILE), 'utf8'));
    const acks = raw && typeof raw === 'object' && raw.acks && typeof raw.acks === 'object' ? raw.acks : {};
    const out = {};
    for (const [slug, until] of Object.entries(acks)) {
      if (typeof slug === 'string' && slug && typeof until === 'string' && DAY_RE.test(until)) out[slug] = until;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeAlarmAcks(L, acks) {
  try {
    mkdirSync(L.context, { recursive: true });
    writeFileSync(join(L.context, ALARM_FILE), JSON.stringify({ acks: acks ?? {} }, null, 2), 'utf8');
  } catch {
    // a read-only ledger must not crash the turn
  }
}

/** Is this slug's alarm suppressed today? */
export function alarmAcked(acks, slug, today = localDay()) {
  const until = acks?.[slug];
  return typeof until === 'string' && until >= today;
}



/**
 * Acknowledge the alarm for one slug, or for every task currently inside the
 * alarm window when `slug` is `all`. `days` is how long the silence lasts
 * (default 1 day). Expired acknowledgements are pruned on write.
 */
export function cmdAlarmAck(L, { slug, days = 1, alarmDays = DEFAULT_BEHAVIOR.alarmDays } = {}) {
  if (slug !== 'all' && !validSlug(String(slug ?? ''))) throw new Error('invalid task slug (or "all")');
  const span = Number.isFinite(Number(days)) ? Math.max(0, Math.min(90, Math.round(Number(days)))) : 1;
  const today = localDay();
  const until = localDay(new Date(Date.parse(`${today}T00:00:00Z`) + span * 86400000));
  const acks = readAlarmAcks(L);
  for (const [key, value] of Object.entries(acks)) if (value < today) delete acks[key];
  const targets = slug === 'all'
    ? reminderCandidates(activeTasks(L), { alarmDays }).map((candidate) => candidate.slug)
    : [String(slug)];
  if (slug !== 'all' && !readTask(L, String(slug))) throw new Error(`Task not found: ${slug}`);
  for (const target of targets) acks[target] = until;
  writeAlarmAcks(L, acks);
  appendLog(L, `todo_alarm ack ${slug === 'all' ? `all (${targets.length})` : slug} until ${until}`);
  return { acked: targets, until };
}
