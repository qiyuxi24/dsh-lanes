/**
 * Where a ledger lives and what its directories are called — the shape of the
 * on-disk tree, with no ledger content and no write.
 *
 * Extracted from the old writer so a read-only consumer (the projection, the CLI)
 * can resolve a ledger root without importing the command layer.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Display/validation order of task states — the single copy every layer uses. */
export const STATES = ['doing', 'todo', 'review', 'blocked'];

/** The two directory names this plugin recognises; the first is preferred. */
export const LEDGER_DIRS = ['_todo', 'todo'];

/**
 * Which directory name is the ledger, resolved in one place.
 *
 * A directory that actually holds a ledger (`tasks.md`) always wins over one
 * that merely exists: a stray empty `_todo/` left behind by an aborted init
 * must not shadow a populated `todo/`, which is the only reading that lets
 * `findRoot` (which looks for `tasks.md`) and this function agree. Bare
 * existence only decides when neither holds a ledger yet, and `_todo` is the
 * name a fresh ledger gets.
 */
export function ledgerDirName(root) {
  const dir = resolve(root);
  for (const name of LEDGER_DIRS) if (existsSync(join(dir, name, 'tasks.md'))) return name;
  for (const name of LEDGER_DIRS) if (existsSync(join(dir, name))) return name;
  return LEDGER_DIRS[0];
}

export function findRoot(startDir, maxDepth = 12) {
  let dir = resolve(startDir);
  for (let i = 0; i < maxDepth; i++) {
    for (const name of LEDGER_DIRS) if (existsSync(join(dir, name, 'tasks.md'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

export function layout(root) {
  const abs = resolve(root);
  const dir = ledgerDirName(abs);
  const base = join(abs, dir);
  return {
    root: abs,
    base,
    dir,
    queue: join(base, 'todo.md'),
    index: join(base, 'tasks.md'),
    tasks: join(base, 'tasks'),
    archived: join(base, 'archived'),
    trash: join(base, 'trash'),
    materials: join(base, 'materials'),
    context: join(base, 'context'),
    now: join(base, 'context', 'now.md'),
    log: join(base, 'context', 'log.md'),
    profile: join(base, 'profile.md'),
  };
}
