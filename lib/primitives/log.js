/**
 * The ledger's append-only context log, `context/log.md`.
 *
 * One entry is one line: `- YYYY-MM-DD HH:mm:ss [#n] text`. The numeric id is
 * stable across appends, so a tool reply can cite `#12` and a later read still
 * resolves it — a positional `L<n>` fallback keeps entries written before ids
 * existed readable.
 *
 * Extracted from the old writer so a domain module that only needs to log
 * (materials, for one) does not have to import the command layer.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { TEXT_BUDGET } from '../foundation/defaults.js';
import { localStamp } from './dates.js';
import { oneLine } from './frontmatter.js';

const LOG_LINE = /^- (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})(?: \[#(\d+)\])? ([\s\S]*)$/;

export function parseLog(text) {
  const entries = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = LOG_LINE.exec(line);
    if (!m) continue;
    const index = entries.length + 1;
    const id = m[2] === undefined ? null : Number(m[2]);
    entries.push({
      index,
      id,
      ref: id === null ? `L${index}` : `#${id}`,
      legacy: id === null,
      time: m[1],
      text: m[3],
      raw: line,
    });
  }
  return entries;
}

export function readLog(L) {
  if (!existsSync(L.log)) return [];
  return parseLog(readFileSync(L.log, 'utf8'));
}

export function nextLogId(entries) {
  let max = 0;
  for (const entry of entries) if (entry.id !== null && entry.id > max) max = entry.id;
  return max + 1;
}

/**
 * Append one entry and return its id.
 *
 * The log file is guaranteed to exist here rather than by calling the store's
 * `ensureLayout`: that kept this module above the writer for one `mkdirSync`.
 */
export function appendLog(L, line) {
  mkdirSync(L.context, { recursive: true });
  const text = existsSync(L.log) ? readFileSync(L.log, 'utf8') : '# Context log\n\n';
  const id = nextLogId(parseLog(text));
  // One log entry is one line: a note carrying a newline (or a forged
  // `- <stamp> [#n] …` line) must not inject a second entry.
  const next = `${text.trimEnd()}\n- ${localStamp()} [#${id}] ${oneLine(line)}\n`;
  writeFileSync(L.log, next, 'utf8');
  return id;
}

/** Resolve `#12`, `L3`, or a bare number against parsed entries. */
export function resolveLogRef(entries, ref) {
  const m = String(ref ?? '').trim().match(/^(#|l)?(\d+)$/i);
  if (!m) return undefined;
  const n = Number(m[2]);
  const marker = (m[1] || '').toLowerCase();
  if (marker === '#') return entries.find((entry) => entry.id === n);
  if (marker === 'l') return entries.find((entry) => entry.index === n);
  return entries.find((entry) => entry.index === n) || entries.find((entry) => entry.id === n);
}

/** One log entry as the CLI/tool reports it, with coverage (`index` of `total`). */
export function logEntry(L, ref) {
  const entries = readLog(L);
  const hit = resolveLogRef(entries, ref);
  if (!hit) return undefined;
  return {
    ref: hit.ref,
    id: hit.id,
    legacy: hit.legacy,
    index: hit.index,
    total: entries.length,
    time: hit.time,
    text: hit.text,
    raw: hit.raw,
  };
}

/** A page of log entries, newest last, with a cursor for the next page back. */
export function logDirectory(L, { limit = 10, before, maxChars = TEXT_BUDGET.logSummary } = {}) {
  const entries = readLog(L);
  const total = entries.length;
  const end = Number.isFinite(before) ? Math.max(0, Math.min(total, before)) : total;
  const start = Math.max(0, end - Math.max(1, limit));
  const rows = entries.slice(start, end).map((entry) => ({
    ref: entry.ref,
    id: entry.id,
    legacy: entry.legacy,
    time: entry.time,
    chars: entry.text.length,
    summary: entry.text.length > maxChars ? entry.text.slice(0, maxChars) + '…' : entry.text,
  }));
  return { total, rows, cursor: start > 0 ? start : undefined };
}
