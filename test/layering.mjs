#!/usr/bin/env node
// Enforces the one architectural rule from docs/architecture.md: dependencies
// point one way, downward, from volatile to stable.
//
// The layer is the directory. `lib/foundation/` is L0, `lib/primitives/` L1,
// `lib/domain/` L2, `lib/state/` L3, `lib/adapters/` L4, and `lib/index.js` is
// the L5 composition root. A new module cannot escape the rule by forgetting to
// register: dropping a file into a directory *is* the declaration, and a file
// loose in `lib/` is refused outright.
//
// A split that is only described in a document rots the moment someone adds a
// convenient import. This test makes the rule mechanical: it reads every module
// under `lib/`, resolves its relative import edges, and fails on a cycle, an
// upward edge, or a module that sits outside a layer directory.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const libDir = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');

/**
 * The layer of every layer directory, and the one file allowed at the root.
 * Add a directory here when a new layer is introduced; adding a *module* needs
 * nothing but putting it in the right directory.
 */
const LAYERS = [
  ['foundation', 0], // pure, depend on nothing inside the plugin
  ['primitives', 1], // pure transforms over plain data
  ['domain', 2],     // one concern each, no I/O except its own file
  ['state', 3],      // ledger state and the command layer
  ['adapters', 4],   // tool definitions, panel routes, prompt, CLI reader
];
const ROOT_LAYER = { 'index.js': 5 };

/** Every `lib` module (recursively), keyed by its path relative to `lib/`. */
function collectModules() {
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name), `${prefix}${entry.name}/`);
      else if (entry.name.endsWith('.js')) out.push(`${prefix}${entry.name}`);
    }
  };
  walk(libDir, '');
  return out.sort();
}

/** The declared layer of a module, or `undefined` when it sits nowhere legal. */
function layerOf(module) {
  if (Object.hasOwn(ROOT_LAYER, module)) return ROOT_LAYER[module];
  const dir = module.split('/')[0];
  const found = LAYERS.find(([name]) => name === dir);
  // Only `<layer>/<file>.js` and `<layer>/<sub>/<file>.js` are inside a layer;
  // a bare `lib/foo.js` is not.
  if (!found || !module.includes('/')) return undefined;
  return found[1];
}

const modules = collectModules();
const edges = new Map();

for (const module of modules) {
  const text = readFileSync(join(libDir, module), 'utf8');
  const targets = new Set();
  for (const match of text.matchAll(/from '(\.[^']+)'/g)) {
    const resolved = relative(libDir, resolve(libDir, dirname(module), match[1])).replace(/\\/g, '/');
    targets.add(resolved);
  }
  edges.set(module, [...targets]);
}

// 1. Every module lives in a layer directory. A loose file in `lib/` has no
//    declared layer, and silently escaping the rule is the one thing this test
//    exists to prevent.
for (const module of modules) {
  assert.notEqual(
    layerOf(module),
    undefined,
    `lib/${module} is outside every layer directory; move it into foundation/ primitives/ domain/ state/ or adapters/`,
  );
}

// 2. No import may point upward, and no import may dangle.
for (const [module, targets] of edges) {
  for (const target of targets) {
    assert.ok(edges.has(target), `lib/${module} imports lib/${target}, which does not exist`);
    assert.ok(
      layerOf(target) <= layerOf(module),
      `lib/${module} (L${layerOf(module)}) imports lib/${target} (L${layerOf(target)}): dependencies point downward only`,
    );
  }
}

// 3. No cycles, which an equal-layer edge could still introduce.
const visiting = new Set();
const done = new Set();
const path = [];
const walk = (module) => {
  if (done.has(module)) return;
  assert.ok(!visiting.has(module), `import cycle: ${[...path, module].join(' -> ')}`);
  visiting.add(module);
  path.push(module);
  for (const target of edges.get(module) ?? []) walk(target);
  path.pop();
  visiting.delete(module);
  done.add(module);
};
for (const module of modules) walk(module);

// 4. The panel talks to the host over HTTP only. This seam is the cleanest one
//    in the codebase and must stay that way.
const client = readFileSync(resolve(libDir, '../client.js'), 'utf8');
assert.doesNotMatch(client, /from '\.\/lib\//, 'client.js must never import lib/ — it talks to /lanes/* routes');
assert.doesNotMatch(client, /require\(['"]\.\/lib\//, 'client.js must not require lib/ either');

const byLayer = LAYERS.map(([name, layer]) => `${name} L${layer}: ${modules.filter((m) => layerOf(m) === layer).length}`);
console.log(`layering: ok (${modules.length} modules, ${[...edges.values()].flat().length} edges) — ${byLayer.join(', ')}`);
