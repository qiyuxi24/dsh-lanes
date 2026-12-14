/**
 * Shared test helpers: a throwaway ledger root, and the two shapes every
 * fixture-using test needs.
 *
 * Before this file each test carried its own `mkdtempSync` setup. They drifted:
 * a few forgot `LANES_ROOT`, one cleaned up with `rmSync` only on the success
 * path, and the temp-directory prefix stopped matching the test name. The
 * one thing they must never do is touch the real global ledger, so the root is
 * always a fresh temp directory and `withLedger` always removes it.
 *
 * Import path from a test: `./_fixture.mjs`.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { layout } from '../lib/foundation/ledger-paths.js';

/**
 * Run `fn` against a brand-new ledger layout, then delete the directory.
 *
 * @param label  a short prefix so a leaked temp directory names its test
 * @param fn     receives the `layout(root)` object
 */
export function withLedger(label, fn) {
  const root = mkdtempSync(join(tmpdir(), `lanes-${label}-`));
  try {
    return fn(layout(root));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** The same, but also hands the raw root to `fn` (routes take a path, not a layout). */
export function withLedgerRoot(label, fn) {
  const root = mkdtempSync(join(tmpdir(), `lanes-${label}-`));
  try {
    return fn({ root, L: layout(root) });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** A ledger layout in a temp directory that outlives the call; caller cleans up. */
export function makeLedger(label) {
  const root = mkdtempSync(join(tmpdir(), `lanes-${label}-`));
  return { root, L: layout(root), cleanup: () => rmSync(root, { recursive: true, force: true }) };
}
