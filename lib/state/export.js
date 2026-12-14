/**
 * The portable copy of a ledger: a JSON bundle of every text file, and the
 * timestamped backup file the panel's "backup" action writes.
 *
 * Read-only over the ledger; the only write is a new file under
 * `context/backups/`. Extracted from the old single-file writer.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { localStamp } from '../primitives/dates.js';

/** The whole ledger as a portable JSON bundle: every text file under the ledger dir. */
export function exportBundle(L) {
  const files = {};
  const walk = (dir, rel) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (relPath.endsWith('context/backups')) continue; // never nest old backups into a new one
        walk(abs, relPath);
      } else if (entry.isFile()) {
        try {
          files[relPath] = readFileSync(abs, 'utf8');
        } catch {
          // ignore an unreadable file rather than fail the whole export
        }
      }
    }
  };
  walk(L.base, L.dir);
  return { kind: 'export', root: L.root, exportedAt: localStamp(), fileCount: Object.keys(files).length, files };
}

/** Write a timestamped JSON backup under `context/backups/`, next to the ledger. */
export function backupLedger(L) {
  const bundle = exportBundle(L);
  const dir = join(L.context, 'backups');
  mkdirSync(dir, { recursive: true });
  const stamp = bundle.exportedAt.replace(/[: ]/g, '-');
  const path = join(dir, `ledger-${stamp}.json`);
  writeFileSync(path, JSON.stringify(bundle, null, 2), 'utf8');
  return { kind: 'backup', root: L.root, path, fileCount: bundle.fileCount, backedUpAt: bundle.exportedAt };
}
