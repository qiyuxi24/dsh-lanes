#!/usr/bin/env node
// The tool-name sets and the registered tool list must agree.
//
// `WRITE_TOOLS` / `STATUS_TOOLS` used to be string literals repeated beside the
// tool definitions in `index.js`, so renaming a tool silently stopped the
// write-class accounting from firing: the ledger stopped noticing its own
// writes and nothing failed. Now the names live in `lib/tool-names.js` and this
// test makes a drift between the list and what is actually registered loud.
//
// It also pins the documented total (21) against the tool reference in
// `docs/tools.md`, so adding or dropping a tool cannot leave the docs behind.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { apply } from '../lib/index.js';
import { STATUS_TOOLS, TOOL_ORDER, WRITE_TOOLS, isStatusTool, isWriteTool } from '../lib/foundation/tool-names.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Register the plugin against a stub host and collect the tool names.
const registered = [];
const ctx = {
  systemPrompt: { section: () => {} },
  tools: { register: (definition) => registered.push(definition.name) },
  webServer: { register: () => () => {} },
  effect: () => () => {},
  on: () => {},
};
apply(ctx, {});

assert.equal(new Set(registered).size, registered.length, 'a tool name was registered twice');

// 0. The registration order is the order the model reads the tools in, and it is
//    pinned in TOOL_ORDER so regrouping the definitions cannot reshuffle it.
assert.deepEqual(registered, TOOL_ORDER, 'the registered tool order drifted from TOOL_ORDER in lib/tool-names.js');

// 1. Every name in the accounting sets is a real tool, and every write tool is
//    in the set — an unlisted write would make the snapshot's accounting lie.
for (const name of WRITE_TOOLS) {
  assert.ok(registered.includes(name), `WRITE_TOOLS lists ${name}, but it is not registered`);
}
const WRITE_PREFIXES = ['todo_add', 'todo_archive', 'todo_checkpoint', 'todo_complete', 'todo_describe', 'todo_edit', 'todo_init', 'todo_material', 'todo_note', 'todo_profile', 'todo_remove', 'todo_schedule', 'todo_status'];
assert.deepEqual(
  [...WRITE_TOOLS].sort(),
  [...WRITE_PREFIXES].sort(),
  'WRITE_TOOLS changed — update the write-class accounting test with it',
);

// 2. The status subset is a subset of the write tools.
for (const name of STATUS_TOOLS) {
  assert.ok(WRITE_TOOLS.includes(name), `STATUS_TOOLS lists ${name}, which is not a write tool`);
}

// 3. The helpers are consistent with the arrays.
for (const name of registered) {
  assert.equal(isWriteTool(name), WRITE_TOOLS.includes(name), `isWriteTool(${name}) disagrees with WRITE_TOOLS`);
  assert.equal(isStatusTool(name), STATUS_TOOLS.includes(name), `isStatusTool(${name}) disagrees with STATUS_TOOLS`);
}

// 4. The count and the names match docs/tools.md, so the reference cannot drift.
const doc = readFileSync(resolve(repo, 'docs/tools.md'), 'utf8');
const documented = new Set([...doc.matchAll(/\|\s*`(todo_[a-z]+)`/g)].map((m) => m[1]));
assert.equal(documented.size, registered.length, `docs/tools.md documents ${documented.size} tools, ${registered.length} are registered`);
for (const name of registered) {
  assert.ok(documented.has(name), `docs/tools.md does not document ${name}`);
}
assert.match(doc, new RegExp(`\\b${registered.length}\\b`), `docs/tools.md never states the total (${registered.length})`);

// 4b. The repository guide states the total too, in prose and in its layout
//     table. It is not generated, so it drifted to 19 while 21 were registered
//     and nothing failed — this is the assertion that would have caught it.
const guide = readFileSync(resolve(repo, 'AGENTS.md'), 'utf8');
const guideTotals = new Set([...guide.matchAll(/\b(\d+)\s+(?:`todo_\*`\s+)?tools?\b/g)].map((m) => Number(m[1])));
for (const stated of guideTotals) {
  assert.equal(stated, registered.length, `AGENTS.md states ${stated} tools, ${registered.length} are registered`);
}
assert.ok(guideTotals.size > 0, 'AGENTS.md no longer states the tool total, so this guard went quiet');

// 5. The prompt section names every tool it tells the model to use — the
//    section is prose, but a tool it names must exist.
const section = readFileSync(resolve(repo, 'lib/index.js'), 'utf8');
for (const match of section.matchAll(/\b(todo_[a-z]+)\b/g)) {
  assert.ok(registered.includes(match[1]), `lib/index.js mentions ${match[1]}, which is not a registered tool`);
}
