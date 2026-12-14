import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cmdAccept } from '../lib/state/completion.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { cmdAdd, cmdSetSection } from '../lib/state/task-repo.js';
import { searchLedger } from '../lib/domain/search.js';

// Full-text search over active and archived task files: title/slug matches rank
// above body matches, the query is case-insensitive, and scope narrows the set.
const root = mkdtempSync(join(tmpdir(), 'lanes-search-'));
try {
  const L = layout(root);
  cmdAdd(L, { slug: 'active-one', title: 'Active one' });
  cmdSetSection(L, { slug: 'active-one', section: 'goal', text: 'Investigate the quantum flux capacitor' });

  cmdAdd(L, { slug: 'old-report', title: 'Old report' });
  cmdSetSection(L, { slug: 'old-report', section: 'acceptance', text: 'Lighthouse beacon calibration done' });
  cmdAccept(L, { slug: 'old-report', evidence: 'lighthouse verified at dawn', signoff: 'ship it', confirmedBy: 'human' });

  const all = searchLedger(root, { query: 'lighthouse', scope: 'all' });
  assert.equal(all.total, 1, 'only the archived record mentions the lighthouse');
  assert.equal(all.results[0].kind, 'archived');
  assert.equal(all.results[0].slug, 'old-report');
  assert.match(all.results[0].snippet, /lighthouse/i, 'the snippet carries the matched text');

  const activeHit = searchLedger(root, { query: 'QUANTUM', scope: 'all' });
  assert.equal(activeHit.total, 1, 'the search is case-insensitive');
  assert.equal(activeHit.results[0].kind, 'task');

  assert.equal(searchLedger(root, { query: 'lighthouse', scope: 'active' }).total, 0, 'scope=active hides archives');
  assert.equal(searchLedger(root, { query: 'quantum', scope: 'archived' }).total, 0, 'scope=archived hides active tasks');

  // A title hit outranks a body-only hit.
  cmdAdd(L, { slug: 'body-mention', title: 'Body mention' });
  cmdSetSection(L, { slug: 'body-mention', section: 'goal', text: 'mentions beacon once' });
  cmdAdd(L, { slug: 'beacon', title: 'Beacon' });
  const ranked = searchLedger(root, { query: 'beacon', scope: 'active' });
  assert.equal(ranked.results[0].slug, 'beacon', 'a title match ranks first');

  // Empty query and limits.
  assert.equal(searchLedger(root, { query: '   ' }).total, 0);
  assert.ok(searchLedger(root, { query: 'e', limit: 1 }).results.length <= 1);
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log('search: ok');
