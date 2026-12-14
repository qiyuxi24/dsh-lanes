/**
 * Ledger Markdown — pure string ⇄ string / string ⇄ object transforms for the
 * generated indexes, the task body sections and the resource table.
 *
 * This is the L1 primitive layer: no `node:fs`, no ledger state, no writes. It
 * was the last big chunk of pure text handling still living inside the old
 * single-file writer; pulling it out means the command layer composes it
 * instead of containing it. Callers import this module directly.
 */
import { TEXT_BUDGET } from '../foundation/defaults.js';
import { DEFAULT_LANG, SECTION_ALIASES, detailLabel, heading, sectionText } from '../foundation/format.js';
import { oneLine } from './frontmatter.js';
import { STATES } from '../foundation/ledger-paths.js';

/** The fixed header of the generated queue, `_todo/todo.md`. */
export const QUEUE_HEAD =
  '# Queue\n\n> Maintained by dsh-lanes; never edit by hand. Only work in progress is referenced here; details live in `tasks.md`.\n\n';

/** The fixed header of the generated index, `_todo/tasks.md`. */
export const INDEX_HEAD =
  '# Task index\n\n> Maintained by dsh-lanes; never edit by hand. A closed task leaves this table and moves to `archived/`.\n\nStates: `todo` / `doing` / `blocked` / `review` (`review` = finished, awaiting the owner sign-off)\n\n';

/** Resource kinds a task may point at. */
export const RESOURCE_KINDS = ['link', 'file', 'session'];

/** Body sections a tool may rewrite through `cmdSetSection`. */
export const WRITABLE_SECTIONS = ['goal', 'subtasks', 'acceptance', 'blocker', 'review'];

/**
 * Render `tasks.md` from the derived items. The order is the display order of
 * the states, then the slug, so the file is stable across runs.
 */
export function renderIndex(items, lang = DEFAULT_LANG) {
  const sorted = [...items].sort((a, b) => STATES.indexOf(a.status) - STATES.indexOf(b.status) || a.slug.localeCompare(b.slug));
  const lines = INDEX_HEAD.trimEnd().split('\n').concat(['']);
  for (const it of sorted) lines.push(`- [${it.status}] **${it.slug}** — ${oneLine(it.title)} → [${detailLabel(lang)}](${it.link})`);
  if (!sorted.length) lines.push('_(no tasks)_');
  lines.push('');
  return lines.join('\n');
}

/** Render `todo.md` from the derived refs. */
export function renderQueue(refs) {
  const lines = QUEUE_HEAD.trimEnd().split('\n').concat(['']);
  for (const r of refs) lines.push(`- [${r.status}] ${r.slug}`);
  if (!refs.length) lines.push('_(queue empty)_');
  lines.push('');
  return lines.join('\n');
}

/** Locate a `## Section` body: its heading offset and where the next heading starts. */
export function sectionBounds(text, name) {
  const match = new RegExp(`^## (?:${SECTION_ALIASES[name].join('|')})\\s*$`, 'm').exec(text);
  if (!match) return undefined;
  const afterHead = match.index + match[0].length;
  const found = text.slice(afterHead).search(/^## /m);
  return { start: match.index, end: found < 0 ? text.length : afterHead + found };
}

/** Replace a section's body in place, or append it when the task never had one. */
export function replaceSection(text, name, content, lang) {
  const block = `${String(content ?? '').trim()}\n`;
  const bounds = sectionBounds(text, name);
  if (!bounds) return `${text.trimEnd()}\n\n${heading(name, lang)}\n\n${block}`;
  const before = text.slice(0, bounds.start);
  const tail = text.slice(bounds.end).replace(/^\r?\n+/, '');
  return `${before}${heading(name, lang)}\n\n${block}${tail ? `\n${tail}` : ''}`;
}

/** Remove a section entirely (heading + body), used to retire the legacy file list. */
export function removeSection(text, name) {
  const bounds = sectionBounds(text, name);
  if (!bounds) return text;
  const before = text.slice(0, bounds.start).replace(/\s+$/, '');
  const tail = text.slice(bounds.end).replace(/^\r?\n+/, '');
  return tail ? `${before}\n\n${tail}` : `${before}\n`;
}

/** Reject body text that would smuggle a level-2 heading into a section. */
export function sectionGuard(text) {
  const bad = String(text ?? '').split(/\r?\n/).find((line) => /^\s*##\s/.test(line));
  if (bad) throw new Error('section text must not contain a level-2 heading');
  return String(text ?? '').trim();
}

/** Parse a task's `## Resources` table back into `{kind, title, target}` rows. */
export function parseResources(body) {
  const out = [];
  for (const line of sectionText(String(body ?? ''), 'resources').split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw.startsWith('- ')) continue;
    const text = raw.slice(2).trim();
    let hit = text.match(/^\[([^\]]*)\]\((https?:\/\/.+)\)\s*$/);
    if (hit) {
      out.push({ kind: 'link', title: hit[1] || hit[2], target: hit[2] });
      continue;
    }
    // `file: <target>` or `file: <target> — <title>`. The em dash separator is
    // used instead of parentheses so a path that itself contains ` (1)` or
    // `Program Files (x86)` is never split: the target is everything before the
    // LAST ` — `, and a target containing that sequence simply stays untitled.
    hit = text.match(/^file:\s*(.+)\s+—\s+(.+?)\s*$/);
    if (hit) {
      out.push({ kind: 'file', title: hit[2], target: hit[1] });
      continue;
    }
    hit = text.match(/^file:\s*(.+?)\s*$/);
    if (hit) {
      out.push({ kind: 'file', title: hit[1], target: hit[1] });
      continue;
    }
    hit = text.match(/^session:\s*(\S+)\s*(?:\((.*)\))?$/);
    if (hit) {
      out.push({ kind: 'session', title: hit[2] || hit[1], target: hit[1] });
      continue;
    }
    hit = text.match(/^(https?:\/\/\S+)\s*$/);
    if (hit) out.push({ kind: 'link', title: hit[1], target: hit[1] });
  }
  return out;
}

/** Render the `## Resources` rows. Throws on an unknown kind. */
export function renderResources(list) {
  const rows = (Array.isArray(list) ? list : []).map((item) => {
    const kind = String(item?.kind ?? '');
    const target = String(item?.target ?? '').trim();
    const title = String(item?.title ?? '').trim();
    if (kind === 'link') return `- [${title || target}](${target})`;
    if (kind === 'file') {
      // A title is only appended when the target itself has no em dash, so the
      // separator can never be mistaken for part of the path.
      const showTitle = title && title !== target && !target.includes(' — ');
      return `- file: ${target}${showTitle ? ` — ${title}` : ''}`;
    }
    if (kind === 'session') return `- session: ${target}${title && title !== target ? ` (${title})` : ''}`;
    throw new Error(`resource: kind must be ${RESOURCE_KINDS.join(' / ')}`);
  });
  return rows.length ? rows.join('\n') : '- ';
}

/**
 * The last real line of a body section, clipped — what a compact snapshot shows
 * instead of the whole progress log. Placeholder lines in parentheses are skipped.
 */
export function lastRealLine(body, name, maxChars = TEXT_BUDGET.progressLine) {
  const m = body.match(new RegExp(`## (?:${SECTION_ALIASES[name].join('|')})\\s*\\n+([\\s\\S]*?)(?=\\n## |$)`));
  if (!m) return '';
  const lines = m[1]
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^[（(].*[）)]$/.test(l));
  const raw = lines.length ? lines[lines.length - 1] : '';
  const line = raw.replace(/^[-*]\s*/, '');
  return line.length > maxChars ? line.slice(0, maxChars) + '…' : line;
}
