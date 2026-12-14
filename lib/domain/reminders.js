/**
 * Deadline reminders — pure selection + a tiny state file, no OS calls here.
 *
 * The panel and the prompt snapshot already warn *inside* a conversation. This
 * module is the "you are not in a session" half: it picks the tasks that are
 * due within the alarm window and not already announced today, and the host
 * turns that list into Windows toasts (see `notify-win.js`).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dueDateOf, localDay } from '../primitives/dates.js';

export const REMINDER_FILE = 'reminders.json';

/** Whole days from a `YYYY-MM-DD` to another; timezone-free so the count is stable. */
function daysBetween(fromKey, toKey) {
  const from = Date.parse(`${fromKey}T00:00:00Z`);
  const to = Date.parse(`${toKey}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return undefined;
  return Math.round((to - from) / 86400000);
}

/**
 * Active tasks due within `alarmDays` (overdue included, negative daysLeft),
 * most urgent first. `tasks` may be either `{ meta, body }` records or bare metas.
 */
export function reminderCandidates(tasks, { alarmDays = 7, today } = {}) {
  const day = today || localDay();
  const out = [];
  for (const task of Array.isArray(tasks) ? tasks : []) {
    const meta = task?.meta ?? task ?? {};
    if (meta.status === 'archived') continue;
    const due = dueDateOf(meta);
    if (!due) continue;
    const daysLeft = daysBetween(day, due);
    if (typeof daysLeft !== 'number' || daysLeft > alarmDays) continue;
    out.push({ slug: String(meta.slug ?? ''), title: String(meta.title ?? meta.slug ?? ''), deadline: due, daysLeft });
  }
  out.sort((a, b) => a.daysLeft - b.daysLeft || a.slug.localeCompare(b.slug));
  return out;
}

/** Notification title + body for one candidate. */
export function buildReminderText(candidate) {
  const title = candidate.title || candidate.slug;
  if (candidate.daysLeft < 0) return { title: `Overdue: ${title}`, body: `This task is ${-candidate.daysLeft} day(s) overdue.` };
  if (candidate.daysLeft === 0) return { title: `Due today: ${title}`, body: 'This task is due today.' };
  if (candidate.daysLeft === 1) return { title: `Due tomorrow: ${title}`, body: 'This task is due tomorrow.' };
  return { title: `Due in ${candidate.daysLeft} days: ${title}`, body: `Deadline ${candidate.deadline}.` };
}

export function readReminderState(L) {
  try {
    const raw = JSON.parse(readFileSync(join(L.context, REMINDER_FILE), 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function writeReminderState(L, state) {
  try {
    mkdirSync(L.context, { recursive: true });
    writeFileSync(join(L.context, REMINDER_FILE), JSON.stringify(state ?? {}, null, 2), 'utf8');
  } catch {
    // a read-only ledger must not crash the reminder loop
  }
}

/**
 * Candidates not already announced *today* with the same daysLeft. A task whose
 * countdown changed (e.g. 3 days → 2) is announced again, once per day.
 */
export function selectUnannounced(candidates, state, { today, limit = 5 } = {}) {
  const day = today || localDay();
  const out = [];
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    const seen = state?.[candidate.slug];
    if (seen && seen.day === day && seen.daysLeft === candidate.daysLeft) continue;
    out.push(candidate);
    if (out.length >= limit) break;
  }
  return out;
}

/** Record what was announced, dropping entries for tasks gone or older than 30 days. */
export function markAnnounced(state, list, { today } = {}) {
  const day = today || localDay();
  const next = { ...(state || {}) };
  for (const candidate of list) next[candidate.slug] = { day, daysLeft: candidate.daysLeft };
  const todayIndex = daysBetween('1970-01-01', day);
  for (const [slug, record] of Object.entries(next)) {
    const at = record && typeof record.day === 'string' ? daysBetween('1970-01-01', record.day) : undefined;
    if (typeof at !== 'number' || typeof todayIndex !== 'number' || todayIndex - at > 30) delete next[slug];
  }
  return next;
}
