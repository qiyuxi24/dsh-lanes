/**
 * The schedule's pure half: line and field parsing, with no file touched.
 *
 * `schedule.js` owns `_todo/schedule.md` — it reads, writes and expands. This
 * module owns only the grammar of one line, because the panel needs that grammar
 * without ever reading a ledger: `parseWhen` decides whether `Mon 08:00-09:40`
 * is a valid slot, and getting it wrong is a validation error, not an I/O one.
 * Keeping it I/O-free means it can sit in L1 and be tested with plain strings.
 *
 * Field order: kind | title | when | place | weeks
 * `place` and `weeks` are optional; `weeks` only applies to weekday entries.
 * `weeks` accepts `1-16`, `1,3,5-9`, or `odd:1-16` / `even:1-16`.
 */

export const KINDS = ['course', 'meeting', 'exam', 'event', 'block'];

const WEEKDAY_TOKENS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PIPE = /\s*\|\s*/;

/** `8` → `08`; times are the only place the schedule pads a number. */
const p2 = (n) => String(n).padStart(2, '0');

/** `1,3,5-9` / `odd:1-16` → `{ parity, weeks }`, or undefined when unusable. */
export function parseWeeks(text) {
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

/** The inverse of `parseWeeks`: collapse the week list back into runs. */
export function formatWeeks(spec) {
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
export function parseWhen(text) {
  const value = String(text ?? '').trim();
  if (!value) return undefined;

  const timed = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2}))?$/);
  if (timed) {
    const date = `${timed[1]}-${timed[2]}-${timed[3]}`;
    if (timed[4] === undefined) return { kind: 'date', date };
    return {
      kind: 'date',
      date,
      start: `${p2(Number(timed[4]))}:${p2(Number(timed[5]))}`,
      end: `${p2(Number(timed[6]))}:${p2(Number(timed[7]))}`,
    };
  }

  const weekly = value.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:,(Mon|Tue|Wed|Thu|Fri|Sat|Sun))*\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (weekly) {
    const days = [...value.matchAll(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/g)].map((m) => WEEKDAY_TOKENS[m[1]]);
    return {
      kind: 'weekly',
      days: [...new Set(days)].sort((a, b) => a - b),
      start: `${p2(Number(weekly[3]))}:${p2(Number(weekly[4]))}`,
      end: `${p2(Number(weekly[5]))}:${p2(Number(weekly[6]))}`,
    };
  }

  return undefined;
}

export function formatWhen(when) {
  if (!when) return '';
  if (when.kind === 'date') {
    return when.start ? `${when.date} ${when.start}-${when.end}` : when.date;
  }
  return `${when.days.map((d) => WEEKDAY_NAMES[d]).join(',')} ${when.start}-${when.end}`;
}

/** One `- when | place | weeks` line of a task's `## Schedule` section → a rule, or undefined. */
export function parseRuleLine(line) {
  const trimmed = String(line ?? '').trim();
  if (!trimmed.startsWith('- ')) return undefined;
  const parts = trimmed.slice(2).split(PIPE).map((s) => s.trim());
  const [whenRaw, place, weeksRaw] = parts;
  const when = parseWhen(whenRaw);
  if (!when) return undefined;
  if (when.kind === 'weekly') {
    const weeks = weeksRaw ? parseWeeks(weeksRaw) : undefined;
    if (weeksRaw && !weeks) return undefined;
    return { when, place: place || undefined, weeks };
  }
  // A one-off date carries no `weeks`; reject the line rather than silently
  // dropping a field the author thought they wrote.
  if (weeksRaw) return undefined;
  return { when, place: place || undefined };
}

/** The inverse of `parseRuleLine`: `when | place | weeks`, without the leading "- ". */
export function formatRuleLine(rule) {
  const segments = [formatWhen(rule.when), rule.place ?? '', rule.weeks ? formatWeeks(rule.weeks) : ''];
  while (segments.length > 1 && !segments[segments.length - 1]) segments.pop();
  return segments.join(' | ');
}

/**
 * Fold an event title to a comparable key: drop a trailing "(…)" detail (the
 * panel appends the time/place there) and every space, then lower-case.
 * `大学英语六级 CET-6（15:00）` and `大学英语六级 CET-6` fold to one key.
 */
export function eventTitleKey(text) {
  return String(text ?? '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/**
 * True when two titles name the same event after folding: exact equality only.
 * Deliberately no substring matching — `高等数学` must not swallow a
 * `高等数学作业` task, and `两门网课考试` is not the task `完成两门网课考试`.
 */
export function sameEventTitle(a, b) {
  const x = eventTitleKey(a);
  const y = eventTitleKey(b);
  return Boolean(x) && x === y;
}

/** One `- kind | title | when | place | weeks` line → an entry, or undefined. */
export function parseLine(line) {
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
