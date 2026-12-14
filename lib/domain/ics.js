import { activeTasks } from '../primitives/task-io.js';
import { layout } from '../foundation/ledger-paths.js';
import { dueDateOf, dueTimeOf, localDay } from '../primitives/dates.js';
import { occurrences } from './schedule.js';
import { LANE_NAME, laneId } from '../foundation/defaults.js';

/**
 * A read-only iCalendar feed of the ledger: one all-day (or timed) VEVENT per
 * task deadline, and one VEVENT per timetable occurrence in the near window.
 * It is generated on demand from the same task files and `schedule.md` the
 * panel reads, so a phone calendar can subscribe to `/lanes/ics` and stay in
 * step without any extra state on disk.
 */

const CRLF = '\r\n';

const pad = (n) => String(n).padStart(2, '0');

/** Fold a content line at 75 octets (RFC 5545), measured in UTF-8 bytes. */
function fold(line) {
  const out = [];
  let current = '';
  let bytes = 0;
  for (const char of String(line)) {
    const size = Buffer.byteLength(char, 'utf8');
    if (bytes + size > 75 && current) {
      out.push(current);
      current = ' ';
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join(CRLF);
}

/** Escape TEXT values: backslash, semicolon, comma and newline (RFC 5545 §3.3.11). */
function escapeText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const dateCompact = (iso) => String(iso).replace(/-/g, '');
const timeCompact = (hm) => String(hm).replace(':', '');

function nextDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d + 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addHour(hm) {
  const [h, m] = String(hm).split(':').map(Number);
  const date = new Date(2000, 0, 1, h, m + 60);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function stampNow(now) {
  const d = now instanceof Date ? now : new Date(now);
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function slugToken(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'item';
}

function eventLines({ uid, stamp, date, start, end, allDay, summary, description, location }) {
  const lines = ['BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`];
  if (allDay) {
    lines.push(`DTSTART;VALUE=DATE:${dateCompact(date)}`);
    lines.push(`DTEND;VALUE=DATE:${dateCompact(nextDay(date))}`);
  } else {
    lines.push(`DTSTART:${dateCompact(date)}T${timeCompact(start)}00`);
    lines.push(`DTEND:${dateCompact(date)}T${timeCompact(end ?? addHour(start))}00`);
  }
  lines.push(`SUMMARY:${escapeText(summary)}`);
  if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
  if (location) lines.push(`LOCATION:${escapeText(location)}`);
  lines.push('END:VEVENT');
  return lines;
}

/**
 * Build the full VCALENDAR text.
 *
 * @param {object} L  ledger layout from `layout(root)`
 * @param {object} [options]
 * @param {number} [options.days]  how far ahead to expand timetable occurrences
 * @param {Date}   [options.now]  clock, injectable for tests
 */
export function buildIcs(L, { days = 60, now = new Date() } = {}) {
  const stamp = stampNow(now);
  const events = [];

  // Tasks: a deadline becomes an all-day event, or a timed one when it carries
  // a clock. Only active tasks are exported — archived work is history.
  for (const task of activeTasks(L)) {
    const date = dueDateOf(task.meta);
    if (!date) continue;
    const time = dueTimeOf(task.meta);
    const slug = String(task.meta.slug ?? '').trim();
    if (!slug) continue;
    const summary = String(task.meta.title ?? task.meta.description ?? slug).trim() || slug;
    const meta = [];
    if (task.meta.description) meta.push(`detail: ${task.meta.description}`);
    if (task.meta.status) meta.push(`status: ${task.meta.status}`);
    const laneName = LANE_NAME[laneId(task.meta.line)];
    if (laneName) meta.push(`lane: ${laneName}`);
    if (task.meta.deadline) meta.push(`due: ${task.meta.deadline}`);
    events.push(
      eventLines({
        uid: `task-${slug}@dsh-lanes`,
        stamp,
        date,
        start: time,
        end: time ? addHour(time) : undefined,
        allDay: !time,
        summary,
        description: meta.join('; '),
        location: undefined,
      }),
    );
  }

  // Timetable: expand recurring entries in the window so a subscriber sees
  // real classes/meetings, not just an abstract rule.
  const from = localDay(now);
  const horizon = new Date(now instanceof Date ? now : new Date(now));
  horizon.setDate(horizon.getDate() + days);
  const to = localDay(horizon);
  let slots = [];
  try {
    slots = occurrences(L, { from, to });
  } catch {
    slots = [];
  }
  for (const slot of slots) {
    events.push(
      eventLines({
        uid: `slot-${slot.kind}-${slot.date}-${slugToken(slot.title)}-${slot.allDay ? 'allday' : timeCompact(slot.start ?? '')}@dsh-lanes`,
        stamp,
        date: slot.date,
        start: slot.start,
        end: slot.end,
        allDay: slot.allDay === true || !slot.start,
        summary: slot.title,
        description: `kind: ${slot.kind}`,
        location: slot.place,
      }),
    );
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//dsh-lanes//ledger//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:dsh-lanes',
  ];
  for (const event of events) lines.push(...event);
  lines.push('END:VCALENDAR');
  return lines.map(fold).join(CRLF) + CRLF;
}

/** Route payload helper: the ICS text plus a couple of counters for the panel. */
export function icsBody(root, { now = new Date() } = {}) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    const text = buildIcs(L, { now });
    const events = (text.match(/BEGIN:VEVENT/g) ?? []).length;
    return { ok: true, kind: 'ics', text, events };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}
