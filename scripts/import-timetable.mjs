#!/usr/bin/env node
/**
 * Import a school timetable (CSV / TSV) as task time rules.
 *
 * Dry-run by default: prints what would be created / attached and what could not
 * be parsed. `--apply` writes, then rebuilds the derived `schedule.md` cache.
 *
 * Excel `.xlsx` is a zip and Node has no built-in reader, so export the sheet to
 * CSV first — this tool is zero-dependency on purpose.
 *
 * Usage:
 *   node scripts/import-timetable.mjs --file <timetable.csv>            # dry-run
 *   node scripts/import-timetable.mjs --file <timetable.csv> --apply    # write
 *   node scripts/import-timetable.mjs --file <t.csv> --root <dir> --json
 */
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

import { globalRoot } from '../lib/foundation/home.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { parseTimetable } from '../lib/domain/timetable-csv.js';
import { applyTimetable, planTimetable } from '../lib/state/timetable-import.js';
import { rebuildSchedule } from '../lib/domain/schedule.js';

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const value = (name) => {
  const at = argv.indexOf(name);
  return at >= 0 ? argv[at + 1] : undefined;
};

const file = value('--file');
if (!file) {
  console.error('usage: node scripts/import-timetable.mjs --file <timetable.csv> [--apply] [--root <dir>] [--json]');
  process.exit(2);
}
const ext = extname(file).toLowerCase();
if (ext === '.xlsx' || ext === '.xls') {
  console.error(`cannot read ${ext} directly (zero dependencies): export the sheet to CSV first, then import that file.`);
  process.exit(2);
}

const apply = flag('--apply');
const asJson = flag('--json');
const root = value('--root') || process.env.LANES_ROOT || globalRoot();
const L = layout(root);

const { entries, errors } = parseTimetable(readFileSync(file, 'utf8'));
const { plan, skipped } = planTimetable(L, entries);
const counts = {
  create: plan.filter((item) => item.action === 'create').length,
  attach: plan.filter((item) => item.action === 'attach').length,
  skipped,
  errors: errors.length,
};

if (asJson) {
  console.log(JSON.stringify({ root: L.root, file, apply, counts, plan, errors }, null, 2));
} else {
  console.log(`ledger: ${L.root}\nfile: ${file} · mode: ${apply ? 'APPLY' : 'dry-run'}`);
  console.log(`parsed ${entries.length} rule(s) · ${errors.length} row error(s)`);
  for (const item of plan) {
    if (item.action === 'create') console.log(`create  ${item.slug}  kind=${item.kind}  rules=${item.lines.join(' ; ')}   (${item.title})`);
    else console.log(`attach  ${item.slug}  += ${item.lines.join(' ; ')}   (${item.title})`);
  }
  for (const error of errors) console.log(`error   row ${error.row}: ${error.reason}`);
  console.log(`\nplan: create ${counts.create} · attach ${counts.attach} · skipped ${counts.skipped} · errors ${counts.errors}`);
}

if (apply && plan.length) {
  const done = applyTimetable(L, plan);
  rebuildSchedule(L);
  console.log(`applied: created ${done.created}, attached ${done.attached}; cache rebuilt`);
}
if (apply && errors.length && !plan.length) {
  console.error('nothing applied because no row was usable');
  process.exit(1);
}
