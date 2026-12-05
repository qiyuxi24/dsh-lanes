import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Where a plugin keeps its per-user data.
 *
 * `$DSH_HOME` is the harness home (see @deepseek-ai/dsh-attachment-local and
 * @deepseek-ai/dsh-storage: both resolve it, then fall back to `~/.dsh`). The
 * sibling plugins on this machine do the same — `$DSH_HOME/dsh-pet`,
 * `$DSH_HOME/dsh-ops`, `$DSH_HOME/dsh-windows-mcp` — so a plugin-owned
 * directory directly under the home is the established convention. Lanes takes
 * `$DSH_HOME/lanes` for itself and never reads another plugin's directory.
 */
export const PLUGIN_DIR = 'lanes';

/**
 * The directory this plugin used before it was renamed to `dsh-lanes`. A
 * machine that already keeps a ledger there keeps using it: a rename must not
 * orphan a user's tasks. New installs get `lanes`.
 */
export const LEGACY_PLUGIN_DIR = 'rails';

/** Env override used by the tests and by anyone running the CLI out of tree. */
export const ROOT_ENV = 'LANES_ROOT';

/** The pre-rename spelling of `ROOT_ENV`; still honoured so scripts keep working. */
export const LEGACY_ROOT_ENV = 'RAILS_ROOT';

export function dshHome() {
  const explicit = process.env.DSH_HOME;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  return join(homedir(), '.dsh');
}

/** A directory counts as a ledger root only when it already holds one. */
function hasLedger(dir) {
  return existsSync(join(dir, '_todo')) || existsSync(join(dir, 'todo'));
}

/**
 * The global ledger root: the directory that contains `_todo/` (or `todo/`).
 * One per machine, independent of the session working directory — a task
 * written in one project is visible in every other.
 *
 * `$LANES_ROOT` (or the legacy `$RAILS_ROOT`) wins outright; otherwise a
 * pre-rename `$DSH_HOME/rails` that still holds a ledger is reused, so an
 * upgrade never points the plugin at an empty directory.
 */
export function globalRoot() {
  for (const name of [ROOT_ENV, LEGACY_ROOT_ENV]) {
    const override = process.env[name];
    if (typeof override === 'string' && override.trim()) return override.trim();
  }
  const home = dshHome();
  const current = join(home, PLUGIN_DIR);
  const legacy = join(home, LEGACY_PLUGIN_DIR);
  if (!hasLedger(current) && hasLedger(legacy)) return legacy;
  return current;
}
