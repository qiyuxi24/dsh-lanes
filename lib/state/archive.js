/**
 * The closed half of the ledger: archived delivery records, the recoverable
 * `trash/`, and the undo path that brings either one back onto the board.
 *
 * Nothing here can destroy a record. `cmdRestore` moves a file back; the two
 * list functions are read-only and feed the panel's History view.
 *
 * Extracted from the old writer; callers import this module directly.
 */
import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

import { localDay } from '../primitives/dates.js';
import { fieldValue, sectionText } from '../foundation/format.js';
import { readFrontmatter } from '../primitives/frontmatter.js';
import { removeSection } from '../primitives/ledger-markdown.js';
import { saveState } from './ledger-state.js';
import { STATES } from '../foundation/ledger-paths.js';
import { appendLog } from '../primitives/log.js';
import { validSlug } from '../foundation/slug.js';
import { taskPath, writeTaskAt } from '../primitives/task-io.js';

/** Read one archived record (frontmatter + body), or null when it is not there. */
export function readArchived(L, slug) {
  if (!validSlug(slug)) return null;
  const path = taskPath(L, slug, 'archived');
  if (!existsSync(path)) return null;
  return { path, ...readFrontmatter(readFileSync(path, 'utf8')) };
}

/** Read a removed entry from `trash/`, preferring the active detail over the archived record. */
export function readTrashed(L, slug) {
  if (!validSlug(slug)) return null;
  for (const name of [`${slug}.md`, `${slug}.archived.md`]) {
    const path = join(L.trash, name);
    if (!existsSync(path)) continue;
    const { meta, body } = readFrontmatter(readFileSync(path, 'utf8'));
    return { path, meta, body, was: name.endsWith('.archived.md') ? 'archived' : 'active' };
  }
  return null;
}

/**
 * Undo a close: move an archived record back onto the active board. This is the
 * recovery path for a mis-clicked accept or drop — the panel's single-level undo
 * — so it must be exact: the delivery record is stripped, `archived` cleared, and
 * the status restored to `review` for a completed task or `todo` for a dropped
 * one (or to an explicit `state`).
 */
export function cmdRestore(L, { slug, state }) {
  if (!validSlug(slug)) throw new Error('invalid task slug');
  const record = readArchived(L, slug);
  const trashed = record ? null : readTrashed(L, slug);
  if (!record && !trashed) throw new Error(`No archived or removed task: ${slug}`);
  if (existsSync(taskPath(L, slug))) throw new Error(`A live task already uses this slug: ${slug}`);
  const source = record ?? trashed;
  const meta = source.meta;
  delete meta.archived;
  const outcome = record ? String(fieldValue(readFileSync(record.path, 'utf8'), 'outcome') || '').toLowerCase() : '';
  const requested = state === undefined || state === null ? null : String(state).trim();
  if (requested && !STATES.includes(requested)) throw new Error(`State must be one of ${STATES.join(' / ')}`);
  // An archived record comes back to `review` (undo of a close); a removed entry
  // comes back to `todo`, because nothing about it says the work was finished.
  meta.status = requested || (record ? (outcome.startsWith('completed') ? 'review' : 'todo') : 'todo');
  meta.updated = localDay();
  let body = removeSection(source.body, 'delivery');
  body = removeSection(body, 'removal');
  writeTaskAt(L, taskPath(L, slug), meta, body);
  unlinkSync(source.path);
  saveState(L);
  appendLog(L, record ? `todo_restore ${slug} → ${meta.status} (undo of archive)` : `todo_restore ${slug} → ${meta.status} (undo of remove)`);
  return `restored ${slug} [${meta.status}] → ${L.dir}/tasks/${slug}.md`;
}

/** Every removed entry, newest first, for the panel's History. Nothing here writes. */
export function listTrash(L) {
  if (!existsSync(L.trash)) return [];
  const out = [];
  for (const name of readdirSync(L.trash)) {
    if (!name.endsWith('.md')) continue;
    const was = name.endsWith('.archived.md') ? 'archived' : 'active';
    const slug = name.slice(0, was === 'archived' ? -'.archived.md'.length : -3);
    if (!validSlug(slug)) continue;
    let text = '';
    try {
      text = readFileSync(join(L.trash, name), 'utf8');
    } catch {
      continue;
    }
    const { meta, body } = readFrontmatter(text);
    const removal = sectionText(body, 'removal');
    const field = (label) => (removal.match(new RegExp(`^- ${label}: (.*)$`, 'm')) || [])[1]?.trim() ?? '';
    out.push({
      slug,
      title: typeof meta.title === 'string' && meta.title ? meta.title : slug,
      line: typeof meta.line === 'string' ? meta.line : '',
      was,
      removed: field('removed') || (typeof meta.updated === 'string' ? meta.updated : ''),
      reason: field('reason') || '',
    });
  }
  out.sort((a, b) => String(b.removed).localeCompare(String(a.removed)) || a.slug.localeCompare(b.slug));
  return out;
}

/**
 * Every archived record, newest first, carrying the delivery fields the active
 * board deliberately hides (completedOn / outcome / evidence / signoff). The
 * panel's History view reads this; nothing here writes.
 */
export function listArchived(L) {
  if (!existsSync(L.archived)) return [];
  const out = [];
  for (const name of readdirSync(L.archived)) {
    if (!name.endsWith('.md')) continue;
    const slug = name.slice(0, -3);
    if (!validSlug(slug)) continue;
    let text = '';
    try {
      text = readFileSync(join(L.archived, name), 'utf8');
    } catch {
      continue;
    }
    const { meta } = readFrontmatter(text);
    out.push({
      slug,
      title: typeof meta.title === 'string' && meta.title ? meta.title : slug,
      line: typeof meta.line === 'string' ? meta.line : '',
      goals: Array.isArray(meta.goals) ? meta.goals : [],
      archived: typeof meta.archived === 'string' ? meta.archived : typeof meta.updated === 'string' ? meta.updated : '',
      outcome: fieldValue(text, 'outcome') || '',
      completedOn: fieldValue(text, 'completedOn') || '',
      evidence: fieldValue(text, 'evidence') || '',
      signoff: fieldValue(text, 'signoff') || '',
      leftover: fieldValue(text, 'leftover') || '',
    });
  }
  out.sort((a, b) => String(b.archived).localeCompare(String(a.archived)) || a.slug.localeCompare(b.slug));
  return out;
}
