import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { localDay, localStamp } from './store.js';
import { isRestDay } from './holidays.js';

/**
 * Schedule model.
 *
 * A ledger answers "what must I finish"; a schedule answers "what already owns
 * my time". They are separate files because they have different lifetimes: a
 * task dies when it is accepted, a course repeats for sixteen weeks and then
 * stops, an exam happens once. Mixing them would force every recurring lecture
 * to be re-entered as a task.
 *
 * One file per repository: `_todo/schedule.md`. Lines are pipe-separated and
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

export const KINDS = ['course', 'meeting', 'exam', 'event', 'block'];

export const WEEKDAY_TOKENS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

const PIPE = /\s*\|\s*/;

const pad2 = (n) => String(n).padStart(2, '0');

export function schedulePath(L) {
  const base = L.base ?? join(L.root, L.dir ?? '_todo');
  return join(base, SCHEDULE_FILE);
}

function blank() {
  return { termStart: undefined, updated: undefined, entries: [] };
}

function parseWeeks(text) {
  if (typeof text !== 'string' || !text.trim()) return undefined;
  const raw = text.trim().toLowerCase();
  const parity = raw.startsWith('odd:') ? 'odd' : raw.startsWith('even:') ? 'even' : undefined;
  const body = parity ? raw.slice(raw.indexOf(':') + 1) : raw;
  const weeks = new Set();
  for (const part of body.split(',')) {
    const chunk = part.trim();
    if (!chunk) continue;
    const range = chunk.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const from = Number(range[1]);
      const to = Number(range[2]);
      for (let w = Math.min(from, to); w <= Math.max(from, to); w += 1) weeks.add(w);
      continue;
    }
    const one = chunk.match(/^(\d+)$/);
    if (one) weeks.add(Number(one[1]));
  }
  if (weeks.size === 0) return undefined;
  if (!parity) return { parity: 'all', weeks: [...weeks].sort((a, b) => a - b) };
  return { parity, weeks: [...weeks].sort((a, b) => a - b) };
}

function formatWeeks(spec) {
  if (!spec) return '';
  const runs = [];
  let start = null;
  let prev = null;
  for (const w of spec.weeks) {
    if (start === null) {
      start = w;
      prev = w;
      continue;
    }
    if (w === prev + 1) {
      prev = w;
      continue;
    }
    runs.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = w;
    prev = w;
  }
  if (start !== null) runs.push(start === prev ? `${start}` : `${start}-${prev}`);
  const body = runs.join(',');
  return spec.parity === 'all' ? body : `${spec.parity}:${body}`;
}

/** `Mon 08:00-09:40` or `2026-12-13 15:00-19:00` or `2026-12-13` */
function parseWhen(text) {
  const value = String(text ?? '').trim();
  if (!value) return undefined;

  const timed = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2}))?$/);
  if (timed) {
    const date = `${timed[1]}-${timed[2]}-${timed[3]}`;
    if (timed[4] === undefined) return { kind: 'date', date };
    return {
      kind: 'date',
      date,
      start: `${pad2(Number(timed[4]))}:${pad2(Number(timed[5]))}`,
      end: `${pad2(Number(timed[6]))}:${pad2(Number(timed[7]))}`,
    };
  }

  const weekly = value.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:,(Mon|Tue|Wed|Thu|Fri|Sat|Sun))*\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (weekly) {
    const days = [...value.matchAll(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/g)].map((m) => WEEKDAY_TOKENS[m[1]]);
    return {
      kind: 'weekly',
      days: [...new Set(days)].sort((a, b) => a - b),
      start: `${pad2(Number(weekly[3]))}:${pad2(Number(weekly[4]))}`,
      end: `${pad2(Number(weekly[5]))}:${pad2(Number(weekly[6]))}`,
    };
  }

  return undefined;
}

function formatWhen(when) {
  if (!when) return '';
  if (when.kind === 'date') {
    return when.start ? `${when.date} ${when.start}-${when.end}` : when.date;
  }
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return `${when.days.map((d) => names[d]).join(',')} ${when.start}-${when.end}`;
}

function parseLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('- ')) return undefined;
  const parts = trimmed.slice(2).split(PIPE).map((s) => s.trim());
  const [kindRaw, title, whenRaw, place, weeksRaw] = parts;
  const kind = String(kindRaw ?? '').toLowerCase();
  if (!KINDS.includes(kind)) return undefined;
  if (!title) return undefined;
  const when = parseWhen(whenRaw);
  if (!when) return undefined;
  const weeks = when.kind === 'weekly' ? parseWeeks(weeksRaw) : undefined;
  return { kind, title, when, place: place || undefined, weeks };
}

export function readSchedule(L) {
  const path = schedulePath(L);
  if (!existsSync(path)) return { ...blank(), path, exists: false };
  const text = readFileSync(path, 'utf8');
  const head = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const data = blank();
  let body = text;
  if (head) {
    body = text.slice(head[0].length);
    for (const line of head[1].split(/\r?\n/)) {
      const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
      if (!kv) continue;
      const value = kv[2].trim().replace(/^["']|["']$/g, '');
      if (kv[1] === 'termStart' && /^\d{4}-\d{2}-\d{2}$/.test(value)) data.termStart = value;
      if (kv[1] === 'updated') data.updated = value;
    }
  }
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

  const data = readSchedule(L);
  if (termStart && /^\d{4}-\d{2}-\d{2}$/.test(termStart)) data.termStart = termStart;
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
function weekNumber(termStart, date) {
  const [y, m, d] = termStart.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  start.setHours(0, 0, 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / (7 * 86400000)) + 1;
}

function dayKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Expand the recurring entries into concrete occurrences inside [from, to].
 * `from`/`to` are `YYYY-MM-DD`; both ends are inclusive.
 */
export function occurrences(L, { from, to, termStart } = {}) {
  const data = readSchedule(L);
  const start = termStart ?? data.termStart;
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
    for (const entry of data.entries) {
      if (entry.when.kind === 'date') {
        if (entry.when.date !== key) continue;
        out.push({
          date: key,
          kind: entry.kind,
          title: entry.title,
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
