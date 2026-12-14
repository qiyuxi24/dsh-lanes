import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { DAY_RE, dueDateOf, localDay, weekNumber } from '../primitives/dates.js';
import { readFrontmatter } from '../primitives/frontmatter.js';
import { isRestDay } from '../foundation/holidays.js';
import { KINDS } from '../foundation/defaults.js';
import { formatWeeks, formatWhen, parseLine, parseWeeks, parseWhen, sameEventTitle } from '../primitives/schedule-parse.js';
import { activeTasks } from '../primitives/task-io.js';
import { rulesOf } from './task-schedule.js';

/**
 * Schedule model.
 *
 * A ledger answers "what must I finish"; a schedule answers "what already owns
 * my time". They are separate files because they have different lifetimes: a
 * task dies when it is accepted, a course repeats for sixteen weeks and then
 * stops, an exam happens once. Mixing them would force every recurring lecture
 * to be re-entered as a task.
 *
 * One file per ledger: `_todo/schedule.md`. Lines are pipe-separated and
 * order-independent:
 *
 *   - course | 高等数学 | Mon 08:00-09:40 | 教西A101 | 1-16
 *   - meeting | 组会 | Wed 19:00-21:00 | 线上 | 1-20
 *   - exam | CSP 第44次 | 2026-12-13 15:00-19:00 | 机考
 *
 * Field order: kind | title | when | place | weeks
 * `place` and `weeks` are optional; `weeks` only applies to weekday entries.
 * `weeks` accepts `1-16`, `1,3,5-9`, or `odd:1-16` / `even:1-16`.
 */

export const SCHEDULE_FILE = 'schedule.md';

export function schedulePath(L) {
  const base = L.base ?? join(L.root, L.dir ?? '_todo');
  return join(base, SCHEDULE_FILE);
}

function blank() {
  return { termStart: undefined, updated: undefined, entries: [] };
}


export function readSchedule(L) {
  const path = schedulePath(L);
  if (!existsSync(path)) return { ...blank(), path, exists: false };
  const text = readFileSync(path, 'utf8');
  // The header is decoded by the one frontmatter reader, so a value written by
  // `render()` (plain, unquoted) and one written through `todo_schedule`'s
  // JSON-escaped path both read back the same way.
  const { meta, body } = readFrontmatter(text);
  const data = blank();
  const scalar = (key) => (typeof meta[key] === 'string' ? meta[key].trim() : '');
  const termStart = scalar('termStart');
  if (DAY_RE.test(termStart)) data.termStart = termStart;
  const updated = scalar('updated');
  if (updated) data.updated = updated;
  for (const line of body.split(/\r?\n/)) {
    const entry = parseLine(line);
    if (entry) data.entries.push(entry);
  }
  return { ...data, path, exists: true };
}

function render(data) {
  const lines = ['---'];
  if (data.termStart) lines.push(`termStart: ${data.termStart}`);
  lines.push(`updated: ${localDay()}`);
  lines.push('---', '', '# Schedule', '');
  lines.push('<!-- kind | title | when | place | weeks — kind: course / meeting / exam / event / block -->', '');
  for (const entry of data.entries) {
    const tail = entry.weeks ? formatWeeks(entry.weeks) : '';
    const segments = [entry.kind, entry.title, formatWhen(entry.when), entry.place ?? '', tail];
    while (segments.length > 3 && !segments[segments.length - 1]) segments.pop();
    lines.push(`- ${segments.join(' | ')}`);
  }
  lines.push('');
  return lines.join('\n');
}

function save(L, data) {
  mkdirSync(join(L.base ?? join(L.root, L.dir ?? '_todo')), { recursive: true });
  data.updated = localDay();
  writeFileSync(schedulePath(L), render(data), 'utf8');
  return data;
}

export function addEntry(L, { kind, title, when, place, weeks, termStart }) {
  const k = String(kind ?? '').toLowerCase();
  if (!KINDS.includes(k)) throw new Error(`kind must be one of ${KINDS.join(' / ')}`);
  if (typeof title !== 'string' || !title.trim()) throw new Error('title is required');
  const parsed = parseWhen(when);
  if (!parsed) throw new Error(`when must be "Mon 08:00-09:40", "2026-12-13 15:00-19:00", or "2026-12-13" — got "${when}"`);
  const weekSpec = parsed.kind === 'weekly' ? parseWeeks(weeks) : undefined;
  if (parsed.kind === 'weekly' && weeks !== undefined && weeks !== null && !weekSpec) {
    throw new Error(`weeks must look like "1-16", "1,3,5-9" or "odd:1-16" — got "${weeks}"`);
  }

  if (parsed.kind === 'date') {
    // A one-off event that already exists as a task is the same event
    // registered twice. Refuse the second copy: the owner keeps one record.
    const clash = activeTasks(L).find((task) => {
      const meta = task.meta ?? {};
      const name = `${meta.title ?? ''}`.trim() || `${meta.description ?? ''}`.trim();
      return dueDateOf(meta) === parsed.date && sameEventTitle(name, title);
    });
    if (clash) {
      const slug = clash.meta?.slug ?? clash.slug ?? 'an existing task';
      throw new Error(`"${title.trim()}" is already a task due ${parsed.date} (${slug}); register it once — edit that task instead of also adding a schedule entry`);
    }
  }

  const data = readSchedule(L);
  if (termStart && DAY_RE.test(termStart)) data.termStart = termStart;
  data.entries.push({ kind: k, title: title.trim(), when: parsed, place: place || undefined, weeks: weekSpec });
  save(L, data);
  return `${k} ${title.trim()} @ ${formatWhen(parsed)}`;
}

export function removeEntry(L, { index, title }) {
  const data = readSchedule(L);
  let at = -1;
  if (Number.isInteger(index) && index >= 1 && index <= data.entries.length) at = index - 1;
  else if (title) at = data.entries.findIndex((entry) => entry.title === title);
  if (at < 0) throw new Error('no such schedule entry');
  const [removed] = data.entries.splice(at, 1);
  save(L, data);
  return `${removed.kind} ${removed.title}`;
}

/** 1-based ISO week index relative to termStart's Monday. */

/** Stable identity of one entry, used to merge task rules with the legacy file. */
function entryKey(entry) {
  return [entry.kind, entry.title, formatWhen(entry.when), entry.place ?? '', entry.weeks ? formatWeeks(entry.weeks) : ''].join('|');
}

/**
 * Time entries derived from the tasks themselves: a task's `## Schedule` rules
 * become entries under the task's `kind` (a plain task falls back to `block`).
 * This is the wide path — any task may carry rules, and the timetable is only
 * one rendering of the merged result.
 */
export function entriesFromTasks(L) {
  const out = [];
  for (const task of activeTasks(L)) {
    const meta = task.meta ?? {};
    const rules = rulesOf(task.body ?? '');
    if (!rules.length) continue;
    const rawKind = String(meta.kind ?? '').toLowerCase();
    const kind = KINDS.includes(rawKind) ? rawKind : 'block';
    const title = `${meta.title ?? ''}`.trim() || `${meta.description ?? ''}`.trim() || String(meta.slug ?? '').trim();
    for (const rule of rules) out.push({ kind, title, slug: String(meta.slug ?? ''), when: rule.when, place: rule.place, weeks: rule.weeks });
  }
  return out;
}

/**
 * Every entry the timetable should show: task-derived rules first, then any
 * legacy `schedule.md` lines, de-duplicated by (kind, title, when, weeks) so a
 * migrated cache never doubles an event.
 */
export function allEntries(L, data = readSchedule(L)) {
  const seen = new Set();
  const out = [];
  const push = (entry) => {
    const key = entryKey(entry);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entry);
  };
  for (const entry of entriesFromTasks(L)) push(entry);
  for (const entry of data.entries) push(entry);
  return out;
}

/** Rewrite `schedule.md` as a pure cache of the tasks' rules, keeping `termStart`. */
export function rebuildSchedule(L) {
  const current = readSchedule(L);
  const derived = entriesFromTasks(L);
  // Keep legacy entries that no task rule *reproduces* — a legacy block is only
  // redundant when a derived rule has the same identity. Matching on the task
  // title alone would drop a block just because a task happens to share its
  // name, even when that task carries no rules at all; compare entry identity
  // instead so rebuilding the cache never silently loses a block.
  const derivedKeys = new Set(derived.map(entryKey));
  const orphans = current.entries.filter((entry) => !derivedKeys.has(entryKey(entry)));
  return save(L, { termStart: current.termStart, updated: undefined, entries: [...derived, ...orphans] });
}

function dayKey(date) {
  return localDay(date);
}

/**
 * Expand the recurring entries into concrete occurrences inside [from, to].
 * `from`/`to` are `YYYY-MM-DD`; both ends are inclusive.
 */
export function occurrences(L, { from, to, termStart } = {}) {
  const data = readSchedule(L);
  const start = termStart ?? data.termStart;
  const entries = allEntries(L, data);
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const cursor = new Date(fy, fm - 1, fd);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(ty, tm - 1, td);
  end.setHours(0, 0, 0, 0);

  const out = [];
  while (cursor.getTime() <= end.getTime()) {
    const key = dayKey(cursor);
    const iso = (cursor.getDay() + 6) % 7; // Monday = 0
    for (const entry of entries) {
      if (entry.when.kind === 'date') {
        if (entry.when.date !== key) continue;
        out.push({
          date: key,
          kind: entry.kind,
          title: entry.title,
          slug: entry.slug,
          start: entry.when.start,
          end: entry.when.end,
          place: entry.place,
          allDay: entry.when.start === undefined,
        });
        continue;
      }
      if (!entry.when.days.includes(iso)) continue;
      // A public holiday cancels the day's classes; recurring entries skip it.
      // One-off dated entries (an exam, a meeting) are kept as written.
      if (isRestDay(key)) continue;
      if (start) {
        const week = weekNumber(start, cursor);
        if (week < 1) continue;
        if (entry.weeks) {
          if (entry.weeks.parity === 'odd' && week % 2 === 0) continue;
          if (entry.weeks.parity === 'even' && week % 2 === 1) continue;
          if (!entry.weeks.weeks.includes(week)) continue;
        }
      }
      out.push({
        date: key,
        kind: entry.kind,
        title: entry.title,
        slug: entry.slug,
        start: entry.when.start,
        end: entry.when.end,
        place: entry.place,
        allDay: false,
      });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

/** Group occurrences by date key, sorted by start time. */
export function byDate(list) {
  const map = new Map();
  for (const item of list) {
    const bucket = map.get(item.date) ?? [];
    bucket.push(item);
    map.set(item.date, bucket);
  }
  for (const bucket of map.values()) bucket.sort((a, b) => String(a.start ?? '').localeCompare(String(b.start ?? '')));
  return map;
}

/**
 * Drop undefined keys. The tool output schema is strict about JSON, and an
 * optional field that was never set (`weeks` on a one-off exam, `place` when
 * blank) must be absent rather than present-and-undefined, or the whole
 * response is rejected as "value is not lossless JSON".
 */
function plain(value) {
  if (Array.isArray(value)) return value.map((item) => plain(item)).filter((item) => item !== undefined);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) {
      const converted = plain(value[key]);
      if (converted !== undefined) out[key] = converted;
    }
    return out;
  }
  return value === undefined ? undefined : value;
}

export function scheduleSummary(L) {
  const data = readSchedule(L);
  return {
    path: data.path,
    exists: data.exists,
    termStart: data.termStart,
    entries: data.entries.map((entry) => plain(entry)),
  };
}
