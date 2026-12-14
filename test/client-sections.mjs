import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripNoise } from './_strip.mjs';

// client.js is one file today. That is a layout choice, not a host limit: the
// module system accepts package-local chunks (`register({ chunk: 'client.x.js',
// deps: ['./client.y.js'] })`, required as `require('./client.x.js')`), and its
// `CLIENT_CHUNK_FILE` / `chunkUrl` / `chunkFilesOf` machinery is present in both
// 0.2 and 0.3. Nothing installed on this machine has exercised it yet, which is
// why the split has not happened — not because it cannot.
//
// So until a chunk split is proven on a real host, the layering lives in banner
// comments, and this test makes that layering real rather than decorative:
//
//   1. the eleven sections exist, exactly once each, in the documented order;
//   2. every top-level declaration appears under some section;
//   3. no declaration references one that lives in a LATER section.
//
// Rule 3 is the actual coupling rule: `views` may use `styles` and `ledger`,
// but `palette` must never reach forward into `views`.
const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, '../client.js'), 'utf8');

const SECTIONS = [
  ['constants', 'ids, route paths and the one refresh interval'],
  ['palette', 'the colour table; every role is a theme token unless profile.md overrides it'],
  ['i18n', 'the message table and the locale bridge into the host'],
  ['http', 'the one read of /lanes/projection'],
  ['styles', 'inline style objects — no CSS framework, no class names'],
  ['floating', 'the floating window: bounds, persistence and its icons'],
  ['state', 'the module-level stores and their subscribe hooks'],
  ['ledger', 'the ledger resource: fetch, cache, retry, and useLedger()'],
  ['calendar-math', 'pure date, lunar and layout helpers — no React, no host'],
  ['views-primitives', 'the small helpers and leaf components the views draw on: nothing here may need a view'],
  ['views', 'every view, in call order — each renders primitives only, never another view'],
  ['shell', 'the three components that mount the app: they own the views, no view owns them'],
  ['register', 'the host registration the module exports'],
];

const lines = source.split(/\r?\n/);
const bannerRe = /^ {4}\/\/ ===== § ([a-z0-9-]+) =+/;
const metaRe = /^ {4}\/\/ (?!=====)(?!-{2,})(\S.*)$/;

// 1. Banner presence, uniqueness and order.
const found = [];
for (let i = 0; i < lines.length; i += 1) {
  const m = bannerRe.exec(lines[i]);
  if (!m) continue;
  const next = lines[i + 1];
  found.push({ name: m[1], at: i, what: (metaRe.exec(next) ?? [])[1] });
}

assert.deepEqual(
  found.map((s) => s.name),
  SECTIONS.map(([name]) => name),
  'client.js sections are missing, duplicated or out of order',
);

for (const [index, [name, what]] of SECTIONS.entries()) {
  assert.equal(found[index].what, what, `the § ${name} banner is missing its one-line description or it drifted`);
}

// 2. Every top-level declaration sits inside a section.
const declRe = /^ {4}(?:async )?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/;
const sectionAt = found.map((s) => s.at);

/** Which section index does line `at` (0-based) belong to? */
function sectionOf(at) {
  let result = -1;
  for (let i = 0; i < sectionAt.length; i += 1) if (sectionAt[i] <= at) result = i;
  return result;
}

const decls = [];
for (let i = 0; i < lines.length; i += 1) {
  const m = declRe.exec(lines[i]);
  if (!m) continue;
  let depth = 0;
  let end = i;
  for (let j = i; j < lines.length && j < i + 600; j += 1) {
    for (const ch of lines[j]) {
      if ('{(['.includes(ch)) depth += 1;
      if ('})]'.includes(ch)) depth -= 1;
    }
    if (depth <= 0) { end = j; break; }
  }
  decls.push({ name: m[1], start: i, end, section: sectionOf(i) });
  i = end;
}

// The factory preamble binds React and h before any section begins; everything
// else must live under a banner.
const PREAMBLE = new Set(['React', 'h']);
const orphan = decls.filter((d) => d.section < 0 && !PREAMBLE.has(d.name));
assert.deepEqual(orphan.map((d) => d.name), [], 'these declarations sit above the first section banner');
assert.deepEqual(
  decls.filter((d) => d.section < 0).map((d) => d.name),
  ['React', 'h'],
  'only React and h may sit above the first section banner',
);

const names = new Set(decls.map((d) => d.name));
const byName = new Map(decls.map((d) => [d.name, d]));

// 3. No reference may point into a later section.
//
// Comments and string literals are stripped first: "Google Calendar" in a
// comment is not a reference to `Calendar`, and a naive scan would both invent
// edges and miss the real ones behind an apostrophe.
const cleanLines = stripNoise(source).split(/\r?\n/);

const violating = [];
for (const d of decls) {
  const body = cleanLines.slice(d.start, d.end + 1).join('\n');
  for (const m of body.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)/g)) {
    const target = byName.get(m[1]);
    if (!target || target.name === d.name) continue;
    if (target.section > d.section) {
      violating.push(`${d.name} (§${SECTIONS[d.section][0]}) -> ${target.name} (§${SECTIONS[target.section][0]})`);
    }
  }
}

assert.deepEqual(
  [...new Set(violating)],
  [],
  `client.js has cross-section forward references:\n  ${[...new Set(violating)].join('\n  ')}`,
);

// The panel is allowed to reach the host only over /lanes/* — never into lib/.
assert.doesNotMatch(source, /from '\.\/lib\//, 'client.js must talk to /lanes/* routes, not import lib/');
assert.doesNotMatch(source, /require\(['"]\.\/lib\//, 'client.js must not require lib/ either');

console.log(`client-sections: ok (${SECTIONS.length} sections, ${decls.length} declarations, ${names.size} unique)`);
