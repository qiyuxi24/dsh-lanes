import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFrontmatter } from '../primitives/frontmatter.js';
import { activeTasks } from '../primitives/task-io.js';
import { layout } from '../foundation/ledger-paths.js';

/**
 * Full-text search over the ledger. History can list archived records, but until
 * now there was no way to search their bodies; this scans the task detail files
 * (active and/or archived) for a case-insensitive substring and returns where it
 * matched plus a short snippet. Read-only: it never writes.
 */

const MAX_LIMIT = 100;

function haystack(meta, body) {
  return [
    String(meta?.slug ?? ''),
    String(meta?.title ?? ''),
    String(meta?.description ?? ''),
    String(body ?? ''),
  ].join('\n');
}

function scoreOf(meta, body, needle) {
  const title = String(meta?.title ?? '').toLowerCase();
  const slug = String(meta?.slug ?? '').toLowerCase();
  const bodyLower = String(body ?? '').toLowerCase();
  if (title.includes(needle)) return 3;
  if (slug.includes(needle)) return 2;
  if (bodyLower.includes(needle)) return 1;
  return 0;
}

function snippetOf(text, needle) {
  const raw = String(text ?? '');
  const at = raw.toLowerCase().indexOf(needle);
  if (at < 0) return '';
  const start = Math.max(0, at - 40);
  const end = Math.min(raw.length, at + needle.length + 40);
  const piece = raw.slice(start, end).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${piece}${end < raw.length ? '…' : ''}`;
}

/**
 * @param {string} root  ledger root
 * @param {{query?: string, scope?: 'all'|'active'|'archived', limit?: number}} options
 */
export function searchLedger(root, { query, scope = 'all', limit = 20 } = {}) {
  const needle = String(query ?? '').trim().toLowerCase();
  if (!needle) return { kind: 'search', query: '', scope, total: 0, results: [] };
  const cap = Math.min(MAX_LIMIT, Math.max(1, Number.isFinite(limit) ? Math.floor(limit) : 20));
  const L = layout(root);
  const results = [];

  if (scope !== 'archived' && existsSync(L.tasks)) {
    for (const task of activeTasks(L)) {
      const score = scoreOf(task.meta, task.body, needle);
      if (score > 0) {
        results.push({
          kind: 'task',
          slug: task.meta.slug,
          title: task.meta.title ?? task.meta.slug,
          status: task.meta.status,
          score,
          snippet: snippetOf(haystack(task.meta, task.body), needle),
        });
      }
    }
  }

  if (scope !== 'active' && existsSync(L.archived)) {
    for (const name of readdirSync(L.archived)) {
      if (!name.endsWith('.md')) continue;
      let text = '';
      try {
        text = readFileSync(join(L.archived, name), 'utf8');
      } catch {
        continue;
      }
      const { meta, body } = readFrontmatter(text);
      const score = scoreOf(meta, body, needle);
      if (score > 0) {
        results.push({
          kind: 'archived',
          slug: meta.slug ?? name.slice(0, -3),
          title: meta.title ?? name.slice(0, -3),
          status: 'archived',
          archived: typeof meta.archived === 'string' ? meta.archived : undefined,
          score,
          snippet: snippetOf(haystack(meta, body), needle),
        });
      }
    }
  }

  results.sort((a, b) => b.score - a.score || String(b.archived ?? '').localeCompare(String(a.archived ?? '')) || a.slug.localeCompare(b.slug));
  return { kind: 'search', query: String(query ?? '').trim(), scope, total: results.length, results: results.slice(0, cap) };
}
