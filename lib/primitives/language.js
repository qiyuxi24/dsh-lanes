/**
 * The scaffold language of one ledger — `context/language`, `en` or `zh`.
 *
 * Kept out of the old writer so the task-file layer can read the language
 * without importing the command layer.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LANG, resolveLang } from '../foundation/format.js';

export const LANGUAGE_FILE = 'language';

export function ledgerLang(L) {
  try {
    const stored = resolveLang(readFileSync(join(L.context, LANGUAGE_FILE), 'utf8'));
    return stored || DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

/**
 * The language this ledger actually recorded, or `null` when it never recorded
 * one. `ledgerLang` hides that difference by answering `DEFAULT_LANG`, which is
 * right for rendering and wrong for deciding whether to inherit: a fresh ledger
 * that has made no choice should follow the host, while one that already chose
 * `en` must keep it even on a Chinese host.
 */
export function storedLedgerLang(L) {
  try {
    return resolveLang(readFileSync(join(L.context, LANGUAGE_FILE), 'utf8'));
  } catch {
    return null;
  }
}

export function setLedgerLang(L, value) {
  const lang = resolveLang(value);
  if (!lang) return ledgerLang(L);
  mkdirSync(L.context, { recursive: true });
  writeFileSync(join(L.context, LANGUAGE_FILE), `${lang}\n`, 'utf8');
  return lang;
}
