/**
 * Resource paths, resolved and probed — the read half of "resources are pointers".
 *
 * A resource target is a pointer, never a copy. To show the owner whether a
 * pointer still points somewhere, and to preview a text/image pointer in the
 * sidebar, the host needs to turn a stored target into a real path and stat it.
 * That is all this module does: no ledger reads, no writes, no target content
 * ever copied back into the ledger.
 *
 * Two shapes are accepted, matching `cmdSetResources`:
 *   - ledger-relative (`docs/note.md`, `assets/`), resolved against the root
 *   - absolute (`<drive>:\dir\a.png`, `\\server\share\a`, `/opt/data/a.png`)
 *
 * Nothing outside the host filesystem is reachable: an unreadable path is
 * reported as `missing`, never guessed.
 */
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, isAbsolute, resolve } from 'node:path';

/** Extensions the sidebar renders inline instead of handing to the OS. */
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif']);
const TEXT_EXT = new Set(['txt', 'md', 'markdown', 'json', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'css', 'html', 'htm', 'xml', 'yml', 'yaml', 'toml', 'ini', 'cfg', 'log', 'csv', 'tsv', 'sh', 'ps1', 'py', 'rb', 'go', 'rs', 'java', 'c', 'h', 'cpp', 'sql', 'tex']);

const MAX_TEXT_BYTES = 256 * 1024;

/** True when a target names an absolute path (drive letter, UNC or POSIX root). */
export function isAbsoluteTarget(target) {
  const value = String(target ?? '').trim();
  return /^[a-zA-Z]:[\\/]/.test(value) || value.startsWith('\\\\') || isAbsolute(value);
}

/**
 * Resolve a stored target to an absolute path. Relative targets join the ledger
 * root; absolute targets pass through. Returns null for an empty target (or a
 * relative one with no root to resolve against).
 */
export function resolveTargetPath(root, target) {
  const value = String(target ?? '').trim();
  if (!value) return null;
  if (isAbsoluteTarget(value)) return resolve(value);
  if (typeof root !== 'string' || !root.trim()) return null;
  return resolve(root, value);
}

function lowerExt(path) {
  return extname(path).replace(/^\./, '').toLowerCase();
}

/** The render kind for an extension: `image`, `text`, or `other` (OS handles it). */
export function previewKindOf(path) {
  const ext = lowerExt(path);
  if (IMAGE_EXT.has(ext)) return 'image';
  if (TEXT_EXT.has(ext)) return 'text';
  return 'other';
}

/**
 * Stat one resource target. Never throws: a missing or unreadable path reports
 * `exists: false` so the panel can grey it out instead of failing the render.
 */
export function probeTarget(root, target) {
  const path = resolveTargetPath(root, target);
  if (!path) return { ok: true, kind: 'invalid', target: String(target ?? ''), exists: false, reason: 'invalid' };
  try {
    const stat = statSync(path);
    return {
      ok: true,
      kind: stat.isDirectory() ? 'dir' : 'file',
      target: String(target).trim(),
      path,
      exists: true,
      size: stat.isDirectory() ? undefined : stat.size,
      mtime: stat.mtime.toISOString(),
      preview: stat.isDirectory() ? 'none' : previewKindOf(path),
    };
  } catch (error) {
    const code = error?.code;
    return {
      ok: true,
      kind: 'missing',
      target: String(target).trim(),
      path,
      exists: false,
      reason: code === 'ENOENT' ? 'missing' : code === 'EACCES' || code === 'EPERM' ? 'denied' : 'unreadable',
    };
  }
}

/** Probe a batch of targets in one call — the board's light existence check. */
export function probeTargets(root, targets) {
  const list = Array.isArray(targets) ? targets : [];
  return { ok: true, kind: 'probes', items: list.map((target) => probeTarget(root, target)) };
}

/**
 * Read a resource for inline rendering. Text is returned decoded (bounded, so a
 * giant log never fills the panel); an image is reported as `image` and the
 * route streams its bytes; anything else is `unsupported` (hand it to the OS).
 */
export function readPreview(root, target, { maxTextBytes = MAX_TEXT_BYTES } = {}) {
  const probe = probeTarget(root, target);
  if (!probe.exists) return { ok: false, kind: probe.kind === 'invalid' ? 'invalid' : 'missing', probe };
  if (probe.kind === 'dir') return { ok: false, kind: 'dir', probe };
  if (probe.preview === 'other') return { ok: false, kind: 'unsupported', probe };
  if (probe.preview === 'text') {
    if (probe.size > maxTextBytes) return { ok: false, kind: 'too-large', probe, limit: maxTextBytes };
    try {
      return { ok: true, kind: 'text', probe, text: readFileSync(probe.path, 'utf8') };
    } catch (error) {
      return { ok: false, kind: 'unreadable', probe, message: String(error?.message ?? error) };
    }
  }
  return { ok: true, kind: 'image', probe };
}

/** A bounded read stream for the image route, so a huge file never loads whole. */
export function imageStream(path) {
  return createReadStream(path);
}

/** The image content-type for a path, or null when it is not a known image. */
export function imageMimeOf(path) {
  const ext = lowerExt(path);
  const map = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif' };
  return map[ext] ?? null;
}
