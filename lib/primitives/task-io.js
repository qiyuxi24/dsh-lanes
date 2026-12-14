/**
 * Task-file I/O — reading and writing one `tasks/<slug>.md`, and listing the
 * board.
 *
 * This is the lowest layer that touches a task file on disk. It sits *below*
 * the old writer so a read-only consumer (`search.js`, `ics.js`, `materials.js`) can
 * read a task without importing the writer, and so a fix to the legacy-`files`
 * migration lives in exactly one place.
 *
 * `node:fs` only, no command layer: callers import this module directly.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { sectionText } from '../foundation/format.js';
import { readFrontmatter, renderFrontmatter } from './frontmatter.js';
import { parseResources, renderResources, replaceSection } from './ledger-markdown.js';
import { ledgerLang } from './language.js';

/** Path of one task file inside a ledger layout. */
export const taskPath = (L, slug, where = 'tasks') => join(L[where], `${slug}.md`);

/** The short name a task shows: its title, falling back to the description. */
export const displayText = (meta) =>
  typeof meta?.title === 'string' && meta.title.trim()
    ? meta.title.trim()
    : typeof meta?.description === 'string'
      ? meta.description.trim()
      : '';

/** Read the legacy `## Related files` body list, used only to migrate old ledgers. */
function parseLegacyFiles(body) {
  return sectionText(body, 'files')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim().replace(/^`|`$/g, ''))
    .filter(Boolean);
}

/**
 * The one writer for a task file. `files` is no longer stored in the
 * frontmatter: a task's file list is the `file` subset of its `## Resources`
 * section. `meta.files` stays a read-time convenience, so it is stripped here,
 * and any legacy frontmatter `files:` entries are folded back into Resources
 * on the way out so an old task migrates instead of silently dropping them.
 */
export function writeTaskAt(L, path, meta, body) {
  const clean = { ...meta };
  const files = Array.isArray(clean.files) ? clean.files.map((f) => String(f).trim()).filter(Boolean) : [];
  delete clean.files;
  let outBody = String(body ?? '');
  if (files.length) {
    const resources = parseResources(outBody);
    const have = new Set(resources.filter((r) => r.kind === 'file').map((r) => r.target));
    const missing = files.filter((f) => !have.has(f));
    if (missing.length) {
      const merged = [...resources, ...missing.map((f) => ({ kind: 'file', target: f, title: f }))];
      outBody = replaceSection(outBody, 'resources', renderResources(merged), ledgerLang(L));
    }
  }
  writeFileSync(path, renderFrontmatter(clean) + outBody, 'utf8');
}

/** Read one task: `{path, meta, body}`, or null when it does not exist. */
export function readTask(L, slug) {
  const p = taskPath(L, slug);
  if (!existsSync(p)) return null;
  const { meta, body } = readFrontmatter(readFileSync(p, 'utf8'));
  // A task's file list is the `file` subset of its `## Resources` section; the
  // frontmatter no longer stores `files`. Lift the two legacy shapes — a
  // frontmatter `files:` array and a `## Related files` body list — into
  // `meta.files` for reading; the next write folds them into Resources and
  // drops the legacy body section (see writeTaskAt / cmdEdit).
  const legacyFront = Array.isArray(meta.files) ? meta.files.map((f) => String(f).trim()).filter(Boolean) : [];
  const legacyBody = parseLegacyFiles(body);
  delete meta.files;
  const files = [];
  const sources = [
    parseResources(body).filter((r) => r.kind === 'file').map((r) => r.target),
    legacyFront,
    legacyBody,
  ];
  for (const list of sources) for (const f of list) if (!files.includes(f)) files.push(f);
  meta.files = files;
  return { path: p, meta, body };
}

/** Every task file currently on the board (not archived), with its metadata. */
export function activeTasks(L) {
  const tasks = [];
  let names = [];
  try {
    names = readdirSync(L.tasks).filter((name) => name.endsWith('.md'));
  } catch {
    return tasks;
  }
  for (const name of names) {
    const task = readTask(L, name.slice(0, -3));
    if (task) tasks.push(task);
  }
  return tasks;
}
