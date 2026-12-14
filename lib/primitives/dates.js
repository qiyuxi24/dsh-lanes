/**
 * Pure date, deadline and priority helpers — **no `node:fs`, no ledger state**.
 *
 * This is the L0 bottom layer: every other module (store, schedule, projection,
 * CLI, and — by mirroring under test — the browser panel) may depend on it, but
 * it depends on nothing except `defaults.js`. Keeping one copy here is what
 * stops the week-number / deadline arithmetic from drifting between the host
 * and the panel.
 */
import { PRIORITY_LADDER } from '../foundation/defaults.js';

/** Priority ladder, most urgent first. Derived from the deadline, never picked by the model. */
export const PRIORITIES = ['P0', 'P1', 'P2', 'P3', 'P4'];

const pad2 = (n) => String(n).padStart(2, '0');

/** A calendar day key, `YYYY-MM-DD` — the one pattern every layer validates against. */
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * True when a value is a *real* calendar day (not just pattern-shaped):
 * `2026-02-31` must not pass. Use `DAY_RE` alone only where the caller already
 * knows the string came from a validated day.
 */
export function isDayKey(value) {
  const text = typeof value === 'string' ? value : '';
  if (!DAY_RE.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  const probe = new Date(y, m - 1, d);
  return probe.getFullYear() === y && probe.getMonth() === m - 1 && probe.getDate() === d;
}

/**
 * Local calendar day, `YYYY-MM-DD`.
 * Never use toISOString() for this: it reports UTC, so anything logged after
 * 16:00 in UTC+8 would land on the previous day — and a ledger whose
 * timestamps drift from the wall clock cannot be reviewed later.
 */
export function localDay(at = new Date()) {
  return `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(at.getDate())}`;
}

/** Local wall-clock stamp, `YYYY-MM-DD HH:mm:ss`. */
export function localStamp(at = new Date()) {
  return `${localDay(at)} ${pad2(at.getHours())}:${pad2(at.getMinutes())}:${pad2(at.getSeconds())}`;
}

/** A deadline is a day with an optional minute: `YYYY-MM-DD` or `YYYY-MM-DD HH:mm`. */
export function parseDeadline(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!match) return undefined;
  const date = match[1];
  const [y, m, d] = date.split('-').map(Number);
  const probe = new Date(y, m - 1, d);
  if (probe.getFullYear() !== y || probe.getMonth() !== m - 1 || probe.getDate() !== d) return undefined;
  const time = match[2] === undefined ? undefined : `${match[2]}:${match[3]}`;
  if (time !== undefined && (Number(match[2]) > 23 || Number(match[3]) > 59)) return undefined;
  return { date, time, text: time ? `${date} ${time}` : date };
}

/** The calendar day of a deadline, `YYYY-MM-DD`, ignoring any minute. */
export function dueDateOf(meta) {
  return parseDeadline(meta?.deadline)?.date;
}

/** The minute of a deadline, `HH:mm`, or undefined for an all-day deadline. */
export function dueTimeOf(meta) {
  return parseDeadline(meta?.deadline)?.time;
}

/** Parsed deadline as a local midnight timestamp, or undefined. */
export function deadlineAt(meta) {
  const date = dueDateOf(meta);
  if (!date) return undefined;
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(y, m - 1, d);
  return Number.isNaN(at.getTime()) ? undefined : at;
}

/**
 * Whole days from today to the deadline; negative means overdue.
 * `at` pins the clock so a caller (or a test) can measure against a fixed
 * instant instead of the wall clock — the projection passes its `now` here.
 */
export function daysUntil(meta, at = new Date()) {
  const deadline = deadlineAt(meta);
  if (deadline === undefined) return undefined;
  const today = new Date(at);
  today.setHours(0, 0, 0, 0);
  return Math.round((deadline.getTime() - today.getTime()) / 86400000);
}

/** Whole days from an ISO date to today (never negative); undefined when unparsable. */
export function daysSince(isoDate) {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return undefined;
  const then = Date.parse(isoDate.slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(then)) return undefined;
  return Math.max(0, Math.floor((Date.now() - then) / 86400000));
}

/**
 * Priority is derived from the deadline, never picked by the model.
 * A human override is stored as priority + prioritySource: "human" and is honoured.
 */
export function priorityFor(meta) {
  const stored = typeof meta?.priority === 'string' ? meta.priority.trim().toUpperCase() : '';
  const source = typeof meta?.prioritySource === 'string' ? meta.prioritySource.trim() : '';
  if (source === 'human' && PRIORITIES.includes(stored)) return { priority: stored, source: 'human' };
  const days = daysUntil(meta);
  if (typeof days !== 'number') return { priority: 'P3', source: 'derived' };
  if (days < 0) return { priority: 'P0', source: 'derived' };
  if (days <= PRIORITY_LADDER.p1Days) return { priority: 'P1', source: 'derived' };
  if (days <= PRIORITY_LADDER.p2Days) return { priority: 'P2', source: 'derived' };
  return { priority: 'P3', source: 'derived' };
}

/** Human age of a millisecond span: "just now" / "5m ago" / "3h ago" / "4d ago". */
export function humanAge(ms) {
  if (!Number.isFinite(ms) || ms < 0) return 'unknown';
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.round(minutes / 60);
  if (hours < 48) return hours + 'h ago';
  return Math.round(hours / 24) + 'd ago';
}

/**
 * 1-based whole-week index relative to `termStart` (a `YYYY-MM-DD` Monday).
 * Integer whole weeks on the UTC calendar so a DST transition does not make the
 * week number stall or repeat. Mirrored by `weekIndexOf` in `client.js`.
 */
export function weekNumber(termStart, dateLike) {
  const [y, m, d] = String(termStart).split('-').map(Number);
  const at = dateLike instanceof Date
    ? { y: dateLike.getFullYear(), m: dateLike.getMonth() + 1, d: dateLike.getDate() }
    : (() => { const [ky, km, kd] = String(dateLike).split('-').map(Number); return { y: ky, m: km, d: kd }; })();
  const startUTC = Date.UTC(y, m - 1, d);
  const atUTC = Date.UTC(at.y, at.m - 1, at.d);
  return Math.floor((atUTC - startUTC) / (7 * 86400000)) + 1;
}

export const REPEAT_RULES = ['daily', 'weekly', 'monthly'];

/**
 * The next due date for a repeating task, on the UTC calendar so DST cannot
 * shift it. Monthly clamps to the target month's last day (Jan 31 → Feb 28/29).
 * Returns undefined for an unknown rule or an unparsable date.
 */
export function addRepeat(dateKey, repeat) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateKey ?? ''));
  if (!match) return undefined;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return undefined;
  const rule = String(repeat ?? '').trim().toLowerCase();
  if (rule === 'daily') date.setUTCDate(date.getUTCDate() + 1);
  else if (rule === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  else if (rule === 'monthly') {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  } else return undefined;
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}
