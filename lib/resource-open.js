/**
 * Hand a resource pointer to the operating system's default application.
 *
 * The panel is a browser sandbox and cannot start a local process, so "open in
 * the default app" lives on the host side and hands the path to the OS opener.
 * This is the one place in the plugin that does that, and it is deliberately
 * narrow:
 *
 *   - the target must resolve to a path that exists;
 *   - it must be one of the task's own registered resources (the caller passes
 *     the allowed list), so an arbitrary path can never be opened by smuggling
 *     it through the query string;
 *   - the process is detached and its spawn error is swallowed: a machine with
 *     no associated application must report failure, not crash the panel.
 *
 * No file content is read or copied — the OS opens the file in place.
 */
import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';

/**
 * Resolve a requested target against the task's registered resources. Returns
 * the absolute path to open, or null when the request is not a registered,
 * existing resource of that task.
 */
export function approvedTargetPath(resources, requested, resolvePath) {
  const want = String(requested ?? '').trim();
  if (!want) return null;
  const list = Array.isArray(resources) ? resources : [];
  // Match on the stored target, normalising backslashes so a path recorded with
  // either separator still matches the one the panel sent.
  const norm = (value) => String(value ?? '').trim().replace(/\\/g, '/');
  const hit = list.find((item) => item && item.kind !== 'link' && item.kind !== 'session' && norm(item.target) === norm(want));
  if (!hit) return null;
  const path = resolvePath(hit.target);
  if (!path) return null;
  try {
    statSync(path);
  } catch {
    return null;
  }
  return path;
}

/**
 * Start the OS default handler for `path`. Returns `{ ok: true }` when the
 * process was spawned, or `{ ok: false, reason }` when it was not. The child is
 * detached and unreferenced so it never holds the host open.
 */
export function openWithDefaultApp(path, { platform = process.platform, spawnImpl = spawn } = {}) {
  if (typeof path !== 'string' || !path.trim()) return { ok: false, reason: 'invalid' };
  try {
    let child;
    if (platform === 'win32') {
      // `Start-Process -FilePath` handles both files (default app) and folders
      // (Explorer). It has no `-LiteralPath` parameter, and passing the path as a
      // separate argv element breaks on spaces, so the path is embedded in a
      // single -Command string with PowerShell single-quote escaping.
      const quoted = `'${path.replace(/'/g, "''")}'`;
      child = spawnImpl('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Start-Process -FilePath ${quoted}`], {
        stdio: 'ignore',
        detached: true,
        windowsHide: true,
      });
    } else if (platform === 'darwin') {
      child = spawnImpl('open', [path], { stdio: 'ignore', detached: true });
    } else {
      child = spawnImpl('xdg-open', [path], { stdio: 'ignore', detached: true });
    }
    child.on?.('error', () => {});
    child.unref?.();
    return { ok: true, kind: 'opened' };
  } catch (error) {
    return { ok: false, reason: String(error?.message ?? error) };
  }
}
