#!/usr/bin/env node
// Guards against the two coupling patterns that caused every bug this repo's
// refactors were fixing: a rule copy-pasted into several modules, and the
// god-module facade coming back by accident.
//
// These are cheap text checks on purpose. `test/layering.mjs` proves the import
// graph points one way; this proves that a *rule* has one home. Together they
// are the mechanical half of "coupling does not silently return".
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const libDir = join(repo, 'lib');

/** Every module under lib/, keyed by path relative to lib/. */
function collect() {
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name), `${prefix}${entry.name}/`);
      else if (entry.name.endsWith('.js')) out.push({ name: `${prefix}${entry.name}`, text: readFileSync(join(dir, entry.name), 'utf8') });
    }
  };
  walk(libDir, '');
  return out;
}

const modules = collect();
const where = (pattern, { exclude = [] } = {}) =>
  modules
    .filter((m) => !exclude.includes(m.name))
    .filter((m) => pattern.test(m.text))
    .map((m) => m.name);

/** A module's file name without its layer directory; the home a rule is named by. */
const baseOf = (name) => name.split('/').pop();

// 1. The slug rule lives in `foundation/slug.js` and nowhere else. It drifted
//    once already: `bridge.js` had a copy without the length check, so a
//    300-character slug passed the panel but was refused by the tool API.
const literalSlug = modules
  .filter((m) => baseOf(m.name) !== 'slug.js' && /\/\^\[a-z0-9\]\[a-z0-9-\]\*\$/.test(m.text))
  .map((m) => m.name);
assert.deepEqual(
  literalSlug,
  [],
  `the slug pattern is duplicated outside lib/foundation/slug.js: ${literalSlug.join(', ')} — import validSlug instead`,
);
assert.ok(
  where(/export function validSlug\(/).some((name) => baseOf(name) === 'slug.js'),
  'lib/foundation/slug.js must export validSlug',
);

// 2. The week-number arithmetic has exactly two homes: the host copy in
//    `primitives/dates.js`, and the panel's deliberate mirror in `client.js`,
//    which cannot import lib/ and is locked by `test/client-parity.mjs`.
const weekMath = where(/7 \* 86400000/);
assert.deepEqual(
  weekMath.map(baseOf).sort(),
  ['dates.js'],
  `the week-number formula leaked into: ${weekMath.join(', ')}`,
);
const client = readFileSync(join(repo, 'client.js'), 'utf8');
assert.match(client, /7 \* 86400000/, 'client.js lost its week-number mirror — update test/client-parity.mjs with it');

// 3. One tool-name table. The write/status name lists were string literals next
//    to the definitions, so renaming a tool silently stopped the accounting.
const toolLists = where(/export const (WRITE_TOOLS|STATUS_TOOLS|TOOL_ORDER)\b/);
assert.deepEqual(
  toolLists.map(baseOf).sort(),
  ['tool-names.js'],
  `tool-name lists leaked into: ${toolLists.join(', ')}`,
);

// 3b. No module may be a barrel: a pure re-export line ("export {...} from")
//     exists only to let old callers keep an import path, which is exactly the
//     coupling the split removed. `store.js` and `bridge.js` went first, then
//     `task-repo.js` kept re-exporting `validSlug`/`cmdEdit`; the last two are
//     already dead weight the day they are written.
const barrels = modules
  .filter((m) => /^\s*export\s*\{[^}]*\}\s*from\s*'/m.test(m.text))
  .map((m) => m.name);
assert.deepEqual(
  barrels,
  [],
  `these modules are re-export barrels — import the module that defines the name instead: ${barrels.join(', ')}`,
);

// 3c. The same trick in its other shape: `export { a, b };` with a local
//     clause. It looks harmless because there is no `from`, but when `a` was
//     imported rather than defined here, it lets a caller reach a third module
//     through this one — and the caller never sees the real home. Three of
//     these survived the split (profile, task-io, context-reader) because this
//     check only matched the `from` form. A name may be re-exported only if
//     this module defines it.
const passThrough = [];
for (const m of modules) {
  for (const clause of m.text.matchAll(/^\s*export\s*\{([^}]*)\}\s*;?\s*$/gm)) {
    for (const part of clause[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/)[0].trim();
      if (!name) continue;
      const defined = new RegExp(`(?:^|\\n)\\s*(?:export\\s+)?(?:async\\s+)?(?:function|const|let|class)\\s+${name}\\b`).test(m.text);
      if (!defined) passThrough.push(`${m.name}: ${name}`);
    }
  }
}
assert.deepEqual(
  passThrough,
  [],
  `these modules re-export a name they only imported — import it from the module that defines it: ${passThrough.join(', ')}`,
);

// 4. The facades stay retired. `store.js` and `bridge.js` each re-exported a
//    whole layer so callers never had to move; keeping either would let new code
//    re-couple to "everything" in one import, which is exactly the coupling the
//    split removed.
//    The check is by file name, not by directory: a revived facade dropped into
//    any layer directory is the same mistake, and "lib/store.js" is only the
//    shape it happened to have before the layers existed.
for (const retired of ['store.js', 'bridge.js']) {
  const revived = modules.filter((m) => baseOf(m.name) === retired);
  assert.equal(revived.length, 0, `lib/${retired} came back — import the specific module instead`);
  const pattern = new RegExp(`(?:from|import\\()\\s*['"][^'"]*${retired.replace('.', '[.]')}['"]`);
  const importers = where(pattern);
  assert.deepEqual(importers, [], `these modules still import the retired facade lib/${retired}: ${importers.join(', ')}`);
}

// 5. No module may re-implement the milestone list parser or the frontmatter
//    decoder: both have exactly one implementation, and a second copy cost two
//    real bugs the last time it existed.
const milestoneParsers = modules
  .filter((m) => baseOf(m.name) !== 'milestones.js')
  .filter((m) => /function (?:parseMilestones|renderMilestones|nextMilestone)\b/.test(m.text))
  .map((m) => m.name);
assert.deepEqual(milestoneParsers, [], `milestone parsing is duplicated in: ${milestoneParsers.join(', ')}`);

const frontmatterDecoders = modules
  .filter((m) => baseOf(m.name) !== 'frontmatter.js')
  .filter((m) => /function (?:readFrontmatter|renderFrontmatter|parseFrontmatter)\b/.test(m.text))
  .map((m) => m.name);
assert.deepEqual(frontmatterDecoders, [], `frontmatter decoding is duplicated in: ${frontmatterDecoders.join(', ')}`);

// 6. Every low-layer module is honest about what it may import. These are the
//    modules docs/architecture.md calls pure; a `node:fs` import there means
//    either the layer table or the module is wrong.
const PURE = ['defaults.js', 'format.js', 'holidays.js', 'tool-names.js', 'slug.js', 'frontmatter.js', 'dates.js',
  'ledger-markdown.js', 'milestones.js', 'accounting.js', 'route-state.js'];
for (const name of PURE) {
  const found = modules.find((m) => baseOf(m.name) === name);
  assert.ok(found, `${name} is missing from lib/`);
  assert.doesNotMatch(
    found.text,
    /from 'node:(?:fs|os|child_process)'/,
    `${name} is declared pure in docs/architecture.md but imports a filesystem/OS module`,
  );
}
