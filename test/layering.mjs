#!/usr/bin/env node
// Enforces the one architectural rule from docs/architecture.md: dependencies
// point one way, downward, from volatile to stable.
//
// A split that is only described in a document rots the moment someone adds a
// convenient import. This test makes the rule mechanical: it reads every module
// under `lib/` (including `lib/tools/`), resolves its relative import edges, and
// fails on a cycle, an upward edge, or an undeclared module.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const libDir = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');

/**
 * The intended layer of every module, keyed by path relative to `lib/`. Anything
 * not listed is a bug in this test, not a licence to place new code anywhere:
 * add the module here when it is created.
 */
const LAYER = {
  // L0 — foundation: pure, depend on nothing inside the plugin.
  'defaults.js': 0,
  'format.js': 0,
  'holidays.js': 0,
  'ledger-paths.js': 0,
  'home.js': 0,
  'context-contract.js': 0,
  'tool-names.js': 0,
  'slug.js': 0,
  // L1 — primitives: pure string/object transforms.
  'frontmatter.js': 1,
  'dates.js': 1,
  'ledger-markdown.js': 1,
  'language.js': 1,
  'task-io.js': 1,
  'log.js': 1,
  'accounting.js': 1,
  'route-state.js': 1,
  'http.js': 1,
  'milestones.js': 2,
  'schedule-parse.js': 1,
  // L2 — domain: one concern each, no I/O except its own file.
  'profile.js': 2,
  'urgency.js': 2,
  'importance.js': 2,
  'readiness.js': 2,
  'focus.js': 2,
  'goal-progress.js': 2,
  'capacity.js': 2,
  'reminders.js': 2,
  'schedule.js': 2,
  'task-schedule.js': 2,
  'timetable-csv.js': 2,
  'materials.js': 2,
  'templates.js': 2,
  'review.js': 2,
  'ics.js': 2,
  'search.js': 2,
  'notify-win.js': 2,
  // Resource pointers: pure path resolution + stat / preview classification.
  'resource-probe.js': 2,
  // OS hand-off for "open in default app": child_process only, no ledger.
  'resource-open.js': 2,
  'alarm.js': 2,
  // L3 — ledger state, the command layer, and the read-only view over them.
  'ledger-state.js': 3,
  'task-fields.js': 2,
  'task-edit.js': 3,
  'task-repo.js': 3,
  'timetable-import.js': 3,
  'completion.js': 3,
  'snapshot.js': 3,
  'archive.js': 3,
  'export.js': 3,
  'projection.js': 3,
  // L4 — adaptation: tool definitions, panel routes, the CLI reader.
  'context-reader.js': 4,
  'prompt.js': 4,
  'routes/tasks.js': 4,
  'routes/records.js': 4,
  'routes/profile.js': 4,
  'routes/panel.js': 4,
  'routes/resources.js': 4,
  'tools/tasks-read.js': 4,
  'tools/tasks-write.js': 4,
  'tools/schedule.js': 4,
  'tools/materials.js': 4,
  'tools/profile.js': 4,
  'tools/context.js': 4,
  'tools/admin.js': 4,
  // L5 — composition root.
  'index.js': 5,
};

/** Every `lib` module (recursively), keyed by its path relative to `lib/`. */
function collectModules() {
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(join(dir, entry.name), `${prefix}${entry.name}/`);
      } else if (entry.name.endsWith('.js')) {
        out.push(`${prefix}${entry.name}`);
      }
    }
  };
  walk(libDir, '');
  return out.sort();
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

// Every module has a declared layer — an undeclared one would silently escape
// the rule below.
for (const module of modules) {
  assert.ok(Object.hasOwn(LAYER, module), `lib/${module} has no declared layer; add it to LAYER in test/layering.mjs`);
}

// 1. No import may point upward. This is the actual rule, and the one that
//    would have caught `materials.js -> store.js`.
for (const [module, targets] of edges) {
  for (const target of targets) {
    assert.ok(edges.has(target), `lib/${module} imports lib/${target}, which does not exist`);
    assert.ok(
      LAYER[target] <= LAYER[module],
      `lib/${module} (L${LAYER[module]}) imports lib/${target} (L${LAYER[target]}): dependencies point downward only`,
    );
  }
}

// 2. No cycles, which an equal-layer edge could still introduce.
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

// 3. The panel talks to the host over HTTP only. This seam is the cleanest one
//    in the codebase and must stay that way.
const client = readFileSync(resolve(libDir, '../client.js'), 'utf8');
assert.doesNotMatch(client, /from '\.\/lib\//, 'client.js must never import lib/ — it talks to /lanes/* routes');
assert.doesNotMatch(client, /require\(['"]\.\/lib\//, 'client.js must not require lib/ either');

console.log(`layering: ok (${modules.length} modules, ${[...edges.values()].flat().length} edges)`);
