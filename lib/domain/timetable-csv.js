/**
 * Import a school timetable from CSV / TSV text into task time rules.
 *
 * Zero dependencies: an `.xlsx` is a zip, which Node cannot read without a
 * library, so Excel users export the sheet to CSV first (the CLI says so). This
 * module is pure — it turns text into `{title, kind, line}` rows using the same
 * `when | place | weeks` grammar a task's `## Schedule` section uses, so an
 * imported row and a hand-typed rule are indistinguishable afterwards.
 */
import { KINDS } from '../foundation/defaults.js';
import { parseRuleLine } from '../primitives/schedule-parse.js';

const HEADER_SYNONYMS = {
  title: ['课程', '课程名称', '名称', '标题', 'title', 'name', 'course'],
  day: ['星期', '星期几', '周几', 'day', 'weekday'],
  date: ['日期', 'date'],
  start: ['开始', '开始时间', 'start', 'begin', 'from'],
  end: ['结束', '结束时间', 'end', 'to'],
  weeks: ['周次', '上课周', '周数', 'weeks', 'week'],
  place: ['地点', '教室', '场地', 'place', 'room', 'location'],
  kind: ['类型', 'kind', 'type'],
};

const DAY_ALIASES = {
  周一: 'Mon', 星期一: 'Mon', mon: 'Mon', monday: 'Mon',
  周二: 'Tue', 星期二: 'Tue', tue: 'Tue', tuesday: 'Tue',
  周三: 'Wed', 星期三: 'Wed', wed: 'Wed', wednesday: 'Wed',
  周四: 'Thu', 星期四: 'Thu', thu: 'Thu', thursday: 'Thu',
  周五: 'Fri', 星期五: 'Fri', fri: 'Fri', friday: 'Fri',
  周六: 'Sat', 星期六: 'Sat', sat: 'Sat', saturday: 'Sat',
  周日: 'Sun', 周天: 'Sun', 星期日: 'Sun', 星期天: 'Sun', sun: 'Sun', sunday: 'Sun',
};

/** Split one delimited line, honouring double-quoted fields. */
function splitLine(line, delimiter) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      cells.push(cell);
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell);
  return cells.map((value) => value.trim());
}

/** Detect the delimiter (tab wins, else comma) and split into rows. */
export function parseTable(text) {
  const lines = String(text ?? '').split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith('#'));
  if (!lines.length) return [];
  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  return lines.map((line) => splitLine(line, delimiter));
}

/** `8:00` / `08:00` / `08:00:00` → `08:00`; anything else → undefined. */
export function normalizeTime(value) {
  const match = String(value ?? '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return undefined;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** A weekday cell in Chinese or English → the `Mon` token, or undefined. */
export function normalizeDay(value) {
  const key = String(value ?? '').trim().toLowerCase().replace(/\s+/g, '');
  return DAY_ALIASES[key];
}

/** `2026/12/16` / `2026-12-16` → `2026-12-16`. */
export function normalizeDate(value) {
  const match = String(value ?? '').trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!match) return undefined;
  return `${match[1]}-${String(match[2]).padStart(2, '0')}-${String(match[3]).padStart(2, '0')}`;
}

function headerIndex(row) {
  const index = {};
  row.forEach((cell, at) => {
    const value = String(cell ?? '').trim().toLowerCase();
    for (const [key, synonyms] of Object.entries(HEADER_SYNONYMS)) {
      if (index[key] === undefined && synonyms.includes(value)) index[key] = at;
    }
  });
  return index;
}

/**
 * Parse a CSV/TSV timetable into rows.
 *
 * Returns `{ entries, errors }`. Each entry is `{ title, kind, line }` where
 * `line` is the canonical `when | place | weeks` rule line. Malformed rows are
 * collected in `errors` (with their 1-based row number) instead of aborting the
 * whole import.
 */
export function parseTimetable(text) {
  const rows = parseTable(text);
  if (!rows.length) return { entries: [], errors: [{ row: 0, reason: 'empty file' }] };
  const header = headerIndex(rows[0]);
  if (header.title === undefined || (header.day === undefined && header.date === undefined)) {
    return { entries: [], errors: [{ row: 1, reason: 'header needs a title column and a day or date column' }] };
  }
  const entries = [];
  const errors = [];
  for (let at = 1; at < rows.length; at += 1) {
    const row = rows[at];
    const rowNo = at + 1;
    const title = String(row[header.title] ?? '').trim();
    if (!title) {
      errors.push({ row: rowNo, reason: 'missing title' });
      continue;
    }
    const day = header.day !== undefined ? normalizeDay(row[header.day]) : undefined;
    const date = header.date !== undefined ? normalizeDate(row[header.date]) : undefined;
    const start = header.start !== undefined ? normalizeTime(row[header.start]) : undefined;
    const end = header.end !== undefined ? normalizeTime(row[header.end]) : undefined;
    const place = header.place !== undefined ? String(row[header.place] ?? '').trim() : '';
    const weeksRaw = header.weeks !== undefined ? String(row[header.weeks] ?? '').trim() : '';
    const kindRaw = header.kind !== undefined ? String(row[header.kind] ?? '').trim().toLowerCase() : '';
    const kind = KINDS.includes(kindRaw) ? kindRaw : 'course';

    let when;
    if (day) {
      if (!start || !end) {
        errors.push({ row: rowNo, reason: 'a weekday row needs a start and end time' });
        continue;
      }
      when = `${day} ${start}-${end}`;
    } else if (date) {
      when = start && end ? `${date} ${start}-${end}` : date;
    } else {
      errors.push({ row: rowNo, reason: 'no usable day or date' });
      continue;
    }
    const segments = [when, place, day ? weeksRaw : ''];
    while (segments.length > 1 && !segments[segments.length - 1]) segments.pop();
    const line = segments.join(' | ');
    if (!parseRuleLine(`- ${line}`)) {
      errors.push({ row: rowNo, reason: `unparseable rule: ${line}` });
      continue;
    }
    entries.push({ title, kind, line });
  }
  return { entries, errors };
}
