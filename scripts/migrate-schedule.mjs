#!/usr/bin/env node
/**
 * Migrate the legacy `_todo/schedule.md` into task-owned time rules.
 *
 * This is the S4 migration of the "wide task model" work: a task file is the
 * single source of truth, its optional `## Schedule` section holds its time
 * rules, and `schedule.md` becomes a derived read-only cache rebuilt from the
 * tasks. The script is a **dry-run by default** — it only prints the plan.
 * Pass `--apply` to write; nothing is written otherwise.
 *
 * Usage:
 *   node scripts/migrate-schedule.mjs                 # dry-run against the global ledger
 *   node scripts/migrate-schedule.mjs --root <dir>    # a specific ledger root
 *   node scripts/migrate-schedule.mjs --apply         # perform the migration
 *   node scripts/migrate-schedule.mjs --json          # machine-readable plan
 */
import { existsSync } from 'node:fs';

import { globalRoot } from '../lib/foundation/home.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { readSchedule, rebuildSchedule } from '../lib/domain/schedule.js';
import { activeTasks, readTask, taskPath, writeTaskAt } from '../lib/primitives/task-io.js';
import { renderRules, rulesOf } from '../lib/domain/task-schedule.js';
import { formatRuleLine, parseRuleLine, sameEventTitle } from '../lib/primitives/schedule-parse.js';
import { replaceSection } from '../lib/primitives/ledger-markdown.js';
import { ledgerLang } from '../lib/primitives/language.js';
import { localDay } from '../lib/primitives/dates.js';
import { cmdAdd } from '../lib/state/task-repo.js';

const argv = process.argv.slice(2);
const apply = argv.includes('--apply');
const asJson = argv.includes('--json');
const rootIndex = argv.indexOf('--root');
const root = (rootIndex >= 0 ? argv[rootIndex + 1] : undefined) || process.env.LANES_ROOT || globalRoot();
const L = layout(root);

const taskName = (task) => String(task.meta.title || task.meta.description || task.meta.slug || '');
const ruleOfEntry = (entry) => ({
  when: entry.when,
  ...(entry.place ? { place: entry.place } : {}),
  ...(entry.weeks ? { weeks: entry.weeks } : {}),
});
const slugByTitle = new Map();
// Start after any course slug already in the ledger so a rerun (or a ledger
// that already got a CSV import) never collides with `course-01` and aborts.
let slugSeq = 0;
for (const task of activeTasks(L)) {
  const hit = String(task.meta.slug).match(/^course-(\d+)$/);
  if (hit) slugSeq = Math.max(slugSeq, Number(hit[1]));
}
const slugFor = (title) => {
  const key = String(title);
  if (!slugByTitle.has(key)) {
    let slug;
    do {
      slugSeq += 1;
      slug = `course-${String(slugSeq).padStart(2, '0')}`;
    } while (existsSync(taskPath(L, slug)) || existsSync(taskPath(L, slug, 'archived')));
    slugByTitle.set(key, slug);
  }
  return slugByTitle.get(key);
};

const legacy = readSchedule(L).entries;
const tasks = activeTasks(L);
const plan = [];
const creates = new Map();

for (const entry of legacy) {
  const rule = ruleOfEntry(entry);
  const line = formatRuleLine(rule);
  let hit = tasks.find((task) => sameEventTitle(taskName(task), entry.title));
  if (!hit && entry.when.kind === 'date') {
    // A one-off entry that names the same day as exactly one task is that task —
    // the title may differ ("完成两门网课考试" vs "两门网课考试"), the day does not.
    const dayHits = tasks.filter((task) => String(task.meta.deadline || '').slice(0, 10) === entry.when.date);
    if (dayHits.length === 1) hit = dayHits[0];
  }
  if (hit) {
    const slug = hit.meta.slug;
    const have = new Set(rulesOf(hit.body).map(formatRuleLine));
    plan.push(
      have.has(line)
        ? { action: 'skip', slug, entry: entry.title, line, why: 'rule already on task' }
        : { action: 'attach', slug, entry: entry.title, line, kind: entry.kind },
    );
    continue;
  }
  const slug = slugFor(entry.title);
  if (!creates.has(slug)) creates.set(slug, { action: 'create', slug, entry: entry.title, kind: entry.kind || 'course', lines: [] });
  const bucket = creates.get(slug);
  if (!bucket.lines.includes(line)) bucket.lines.push(line);
}
for (const bucket of creates.values()) plan.push(bucket);

const counts = {
  create: plan.filter((item) => item.action === 'create').length,
  attach: plan.filter((item) => item.action === 'attach').length,
  skip: plan.filter((item) => item.action === 'skip').length,
};

if (asJson) {
  console.log(JSON.stringify({ root: L.root, apply, counts, plan }, null, 2));
} else {
  console.log(`ledger: ${L.root}`);
  console.log(`legacy schedule entries: ${legacy.length} · tasks: ${tasks.length} · mode: ${apply ? 'APPLY' : 'dry-run'}`);
  for (const item of plan) {
    if (item.action === 'attach') console.log(`attach  ${item.slug}  += ${item.line}   (legacy: ${item.entry})`);
    else if (item.action === 'create') console.log(`create  ${item.slug}  kind=${item.kind}  rules=${item.lines.join(' ; ')}   (legacy: ${item.entry})`);
    else console.log(`skip    ${item.slug}  (${item.why})`);
  }
  console.log(`\nplan: create ${counts.create} · attach ${counts.attach} · skip ${counts.skip}`);
}

if (apply) {
  for (const item of plan) {
    if (item.action === 'skip') continue;
    if (item.action === 'create') {
      // A course is "in progress" from the moment it is registered (it is
      // already being attended); the template supplies the empty subtask row.
      cmdAdd(L, { slug: item.slug, title: item.entry, kind: item.kind, status: item.kind === 'course' ? 'doing' : 'todo', schedule: item.lines });
      continue;
    }
    // attach: append the rule to the existing task's `## Schedule` section.
    const task = readTask(L, item.slug);
    if (!task) continue;
    const rule = parseRuleLine(`- ${item.line}`);
    if (!rule) continue;
    const rules = rulesOf(task.body);
    if (item.kind && !task.meta.kind) task.meta.kind = item.kind;
    task.meta.updated = localDay();
    task.body = replaceSection(task.body, 'schedule', renderRules([...rules, rule]), ledgerLang(L));
    writeTaskAt(L, task.path, task.meta, task.body);
  }
  // The cache is derived again from the tasks (termStart is preserved).
  rebuildSchedule(L);
  console.log('applied; `schedule.md` rebuilt as a derived cache');
}
