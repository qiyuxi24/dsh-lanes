import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Where a plugin keeps its per-user data.
 *
 * `$DSH_HOME` is the harness home (see @deepseek-ai/dsh-attachment-local and
 * @deepseek-ai/dsh-storage: both resolve it, then fall back to `~/.dsh`). The
 * sibling plugins on this machine do the same — `$DSH_HOME/dsh-pet`,
 * `$DSH_HOME/dsh-ops`, `$DSH_HOME/dsh-windows-mcp` — so a plugin-owned
 * directory directly under the home is the established convention. Rails takes
 * `$DSH_HOME/rails` for itself and never reads another plugin's directory.
 */
export const PLUGIN_DIR = 'rails';

/** Env override used by the tests and by anyone running the CLI out of tree. */
export const ROOT_ENV = 'RAILS_ROOT';

export function dshHome() {
  const explicit = process.env.DSH_HOME;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  return join(homedir(), '.dsh');
}

/**
 * The global ledger root: the directory that contains `_todo/` (or `todo/`).
 * One per machine, independent of the session working directory — a task
 * written in one project is visible in every other.
 */
export function globalRoot() {
  const override = process.env[ROOT_ENV];
  if (typeof override === 'string' && override.trim()) return override.trim();
  return join(dshHome(), PLUGIN_DIR);
}
