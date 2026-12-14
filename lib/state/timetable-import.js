/**
 * Turn parsed timetable rows into task time rules — the write half of the CSV
 * import.
 *
 * `timetable-csv.js` is pure text → rows; this module is the command layer that
 * groups those rows by course, matches them against existing tasks, and either
 * attaches the rules to a task or creates one. `scripts/import-timetable.mjs`
 * is the CLI; the panel and tools can reuse the same plan/apply split later.
 */
import { existsSync } from 'node:fs';

import { sameEventTitle, formatRuleLine, parseRuleLine } from '../primitives/schedule-parse.js';
import { renderRules, rulesOf } from '../domain/task-schedule.js';
import { replaceSection } from '../primitives/ledger-markdown.js';
import { ledgerLang } from '../primitives/language.js';
import { localDay } from '../primitives/dates.js';
import { activeTasks, readTask, taskPath, writeTaskAt } from '../primitives/task-io.js';
import { cmdAdd } from './task-repo.js';

const taskName = (task) => String(task.meta.title || task.meta.description || task.meta.slug || '');

/** Canonical form of a rule line, so `Mon 8:00-9:40` and `Mon 08:00-09:40` dedupe as one. */
function canonicalLine(line) {
  const rule = parseRuleLine(`- ${line}`);
  return rule ? formatRuleLine(rule) : String(line ?? '').trim();
}

/** The next free `course-NN` slug, starting after any that already exist. */
function nextCourseSlug(L, taken) {
  let max = 0;
  for (const task of activeTasks(L)) {
    const hit = String(task.meta.slug).match(/^course-(\d+)$/);
    if (hit) max = Math.max(max, Number(hit[1]));
  }
  let n = max;
  for (;;) {
    n += 1;
    const slug = `course-${String(n).padStart(2, '0')}`;
    if (!taken.has(slug) && !existsSync(taskPath(L, slug)) && !existsSync(taskPath(L, slug, 'archived'))) return slug;
  }
}

/**
 * Group rows into per-title buckets and match them against existing tasks.
 * Returns `{ plan, skipped }`: `plan` items are `{action:'attach'|'create', ...}`,
 * `skipped` counts rows whose rule already sits on the task.
 */
export function planTimetable(L, entries) {
  const tasks = activeTasks(L);
  const taken = new Set();
  const attaches = new Map();
  const creates = new Map();
  let skipped = 0;

  for (const entry of entries) {
    const line = canonicalLine(entry.line);
    const kind = entry.kind || 'course';
    const hit = tasks.find((task) => sameEventTitle(taskName(task), entry.title));
    if (hit) {
      const slug = hit.meta.slug;
      if (!attaches.has(slug)) {
        attaches.set(slug, { action: 'attach', slug, title: hit.meta.title || entry.title, kind, lines: new Set(), existing: new Set(rulesOf(hit.body).map(formatRuleLine)) });
      }
      const bucket = attaches.get(slug);
      if (bucket.existing.has(line) || bucket.lines.has(line)) {
        skipped += 1;
        continue;
      }
      bucket.lines.add(line);
      continue;
    }
    if (!creates.has(entry.title)) {
      const slug = nextCourseSlug(L, taken);
      taken.add(slug);
      creates.set(entry.title, { action: 'create', slug, title: entry.title, kind, lines: new Set() });
    }
    const bucket = creates.get(entry.title);
    if (bucket.lines.has(line)) {
      skipped += 1;
      continue;
    }
    bucket.lines.add(line);
  }

  const plan = [];
  for (const bucket of attaches.values()) if (bucket.lines.size) plan.push({ ...bucket, lines: [...bucket.lines] });
  for (const bucket of creates.values()) plan.push({ ...bucket, lines: [...bucket.lines] });
  return { plan, skipped };
}

/** Apply a plan. Does not rebuild the schedule cache — the caller does that. */
export function applyTimetable(L, plan) {
  let created = 0;
  let attached = 0;
  for (const item of plan) {
    if (item.action === 'create') {
      cmdAdd(L, {
        slug: item.slug,
        title: item.title,
        kind: item.kind,
        status: item.kind === 'course' ? 'doing' : 'todo',
        schedule: item.lines,
      });
      created += 1;
      continue;
    }
    const task = readTask(L, item.slug);
    if (!task) continue;
    const rules = rulesOf(task.body);
    const seen = new Set(rules.map(formatRuleLine));
    for (const line of item.lines) {
      if (seen.has(line)) continue;
      const rule = parseRuleLine(`- ${line}`);
      if (rule) {
        rules.push(rule);
        seen.add(line);
      }
    }
    if (item.kind && !task.meta.kind) task.meta.kind = item.kind;
    task.meta.updated = localDay();
    task.body = replaceSection(task.body, 'schedule', renderRules(rules), ledgerLang(L));
    writeTaskAt(L, task.path, task.meta, task.body);
    attached += 1;
  }
  return { created, attached };
}
