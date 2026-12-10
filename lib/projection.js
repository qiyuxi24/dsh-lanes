
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deriveState } from './ledger-state.js';
import { layout, STATES } from './ledger-paths.js';
import { parseMilestones, nextMilestone } from './milestones.js';
import { daysUntil, parseDeadline, priorityFor } from './dates.js';
import { readFrontmatter } from './frontmatter.js';
import { PROJECTION_WINDOW } from './defaults.js';
import { readMaterials } from './materials.js';
import { allEntries, occurrences, readSchedule } from './schedule.js';
import { holidayList } from './holidays.js';
import { urgencyOf } from './urgency.js';
import { dependencyCounts, importanceOf } from './importance.js';
import { focusRank } from './focus.js';
import { goalProgress } from './goal-progress.js';
import { capacityPlan } from './capacity.js';
import { readProfile } from './profile.js';
import { sectionText } from './format.js';
import { hasWeeklyRules } from './task-schedule.js';

/**
 * Pull scheduling and source-routing fields out of a task's frontmatter.
 *
 * The header is decoded by `frontmatter.readFrontmatter` — the one place that
 * owns the on-disk shape and its JSON escaping. A second hand-rolled regex here
 * used to double-escape a quoted value (`Dr \"Q\" Smith` reached the panel) and
 * silently dropped `priority` / `prioritySource`, so a human priority override
 * never survived into the projection. Both bugs were this duplicate decoder.
 */

/** A kind that repeats by nature and should not clutter the four-quadrant board. */
const RECURRING_KINDS = new Set(['course', 'meeting', 'block']);
function isRecurringKind(kind) {
  return RECURRING_KINDS.has(String(kind ?? '').trim().toLowerCase());
}

function detailSchedule(text) {
  const { meta } = readFrontmatter(text);
  const scalar = (key) => {
    const value = meta[key];
    return typeof value === 'string' ? value.trim() : '';
  };
  const line = scalar('line').toUpperCase();
  const parsedDeadline = parseDeadline(scalar('deadline'));
  const updated = scalar('updated');
  const score = (key) => {
    const raw = scalar(key);
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : undefined;
  };
  const hours = (key) => {
    const raw = scalar(key);
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const flag = (key, fallback) => {
    const raw = scalar(key).toLowerCase();
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  };
  // `readFrontmatter` already decodes an array field; a legacy bare list still
  // arrives as one comma-joined string and is split the old way.
  const list = (key) => {
    const value = meta[key];
    if (Array.isArray(value)) return value.length ? value.map(String) : undefined;
    const raw = scalar(key);
    if (!raw) return undefined;
    const items = raw.split(',').map((s) => s.trim()).filter(Boolean);
    return items.length ? items : undefined;
  };
  return {
    // The short name and its longer detail travel separately: the panel renders
    // `title` as the task name and `description` as the detail beneath it.
    title: scalar('title'),
    detail: scalar('description'),
    line: ['A', 'B', 'C', 'D'].includes(line) ? line : undefined,
    deadline: parsedDeadline?.text,
    dueDate: parsedDeadline?.date,
    dueTime: parsedDeadline?.time,
    matrixHidden: flag('matrixHidden', undefined),
    // A recurring thing (a course, a shift, a meeting block) is not a one-off
    // deadline you triage in the four-quadrant board: its whole point is that it
    // repeats. Derive that from the task itself — an explicit `kind` of
    // course/meeting/block, or at least one *weekly* time rule — so the owner
    // does not have to remember to hide every import. A one-off dated exam or
    // event has a real deadline and stays in the matrix. An explicit
    // `matrixHidden: false` still forces a task back in.
    recurring: isRecurringKind(scalar('kind')) || hasWeeklyRules(text),
    judge: scalar('judge') || undefined,
    parent: scalar('parent') || undefined,
    kind: scalar('kind') || undefined,
    urgency: score('urgency'),
    importance: score('importance'),
    effortHuman: hours('effortHuman'),
    effortAi: hours('effortAi'),
    aiDoable: flag('aiDoable', true),
    goals: list('goals'),
    dependsOn: list('depends_on'),
    // The stored human override rides along: the deadline ladder is derived in
    // `priorityFor`, but only this pair lets it outrank the deadline.
    priority: scalar('priority') || undefined,
    prioritySource: scalar('prioritySource') || undefined,
    sourceSession: scalar('sourceSession') || undefined,
    updated: /^\d{4}-\d{2}-\d{2}$/.test(updated) ? updated : undefined,
  };
}

/** Days from `now` to a deadline's calendar day; negative means overdue. */
function daysLeft(deadline, now = new Date()) {
  if (!deadline) return undefined;
  return daysUntil({ deadline }, now);
}

/** Priority comes from the store's single ladder (human override honoured). */
function priorityOf(meta) {
  return priorityFor(meta).priority;
}

/**
 * Read the projection of one ledger root.
 *
 * `now` pins the clock the derived fields are measured against (days left and
 * the urgency curve). Production omits it, so the panel follows the wall clock;
 * a test passes a fixed instant instead of drifting as real dates pass.
 *
 * The argument is the ledger root itself (the directory holding `_todo/`), not
 * a session working directory: the ledger is global, so the panel is never at
 * the mercy of which folder a window happens to be in.
 */
export function readProjection(ledgerRoot, { cwd, now } = {}) {
  const root = resolve(ledgerRoot);
  // One rule for "which directory is the ledger": `ledgerDirName` already
  // prefers the directory that holds a `tasks.md` over one that merely exists.
  // Re-deriving it here is how the panel and the CLI came to disagree about a
  // root carrying both an empty `_todo/` and a populated `todo/`.
  const L = layout(root);
  const { base, dir } = L;
  if (!existsSync(join(base, 'tasks.md'))) return { kind: 'absent', root, cwd: cwd ?? root };
  try {
    // Task detail files are the single source of truth; deriveState rebuilds the
    // list from them, so a stale tasks.md/todo.md can never fail the projection.
    const state = deriveState(L);
    if (state.problems.length) return { kind: 'inconsistent', cwd: cwd ?? root, root };
    const indexed = state.indexItems.map((entry) => ({ status: entry.status, slug: entry.slug, description: entry.title, link: entry.link }));
    const schedule = new Map();
    for (const item of indexed) {
      const detail = readFileSync(join(base, 'tasks', `${item.slug}.md`), 'utf8');
      // The review request rides on the projection so a `review` row can show what
      // the owner is being asked to accept before the accept button, not only
      // after opening the task.
      const asked = sectionText(detail, 'review').trim();
      schedule.set(item.slug, { ...detailSchedule(detail), milestones: parseMilestones(detail), reviewRequest: asked ? asked.slice(0, 240) : undefined });
    }
    const profile = readProfile(L);
    const scoring = profile.scoring;
    const tuning = { a: scoring.urgencyA, b: scoring.urgencyB, c: scoring.urgencyC };
    const dependents = dependencyCounts(indexed.map((item) => ({ slug: item.slug, dependsOn: schedule.get(item.slug)?.dependsOn })));
    const tasks = indexed
      .map((item) => {
        const extra = schedule.get(item.slug) ?? {};
        const daysLeft_ = daysLeft(extra.deadline, now);
        const auto = urgencyOf({
          deadline: extra.deadline,
          effortHuman: extra.effortHuman,
          effortAi: extra.effortAi,
          aiDoable: extra.aiDoable !== false,
          perDay: scoring.focusHoursPerDay,
          tuning,
          // `now` is pinable for tests; `urgencyOf` defaults to the wall clock
          // when it is left undefined.
          ...(now === undefined ? null : { now }),
        });
        const weight = importanceOf({
          goals: profile.goals,
          taskGoals: extra.goals,
          line: extra.line,
          dependents: dependents[item.slug] ?? 0,
          scoring,
        });
        return {
          ...item,
          ...extra,
          milestones: extra.milestones ?? [],
          milestoneTotal: (extra.milestones ?? []).length,
          milestoneDone: (extra.milestones ?? []).filter((m) => m.done).length,
          nextMilestone: nextMilestone(extra.milestones ?? []),
          // A recurring block stays out of the board unless the owner explicitly
          // unhid it (`matrixHidden: false`) — see detailSchedule's `recurring`.
          matrixHidden: extra.matrixHidden === false ? false : Boolean(extra.matrixHidden) || Boolean(extra.recurring),
          daysLeft: daysLeft_,
          urgencyAuto: auto?.score,
          overdue: auto?.overdue === true,
          effortRemaining: auto && Number.isFinite(auto.remaining) ? Math.round(auto.remaining * 10) / 10 : undefined,
          importanceAuto: weight.score,
          importanceWhy: weight.why,
          importanceModel: weight.model,
          priority: priorityOf({ deadline: extra.deadline, priority: extra.priority, prioritySource: extra.prioritySource }),
        };
      })
      .sort((a, b) => STATES.indexOf(a.status) - STATES.indexOf(b.status) || a.slug.localeCompare(b.slug));
    const counts = Object.fromEntries(STATES.map((state) => [state, tasks.filter((task) => task.status === state).length]));
    const materials = readMaterials(L);
    // Course / meeting blocks live beside the ledger, not inside it. They are
    // expanded for a window so the panel can render a week without re-reading
    // the file on every tick.
    let timetable = { termStart: undefined, entries: [], days: [], holidays: [] };
    try {
      const data = readSchedule(L);
      timetable = { termStart: data.termStart, entries: allEntries(L, data), days: [], holidays: holidayList() };
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      // Symmetric window: the month grid can be navigated backwards as well as
      // forwards, so past weeks must carry their timetable dots too.
      const earlier = new Date(today.getTime() - PROJECTION_WINDOW.backDays * 86400000);
      const from = `${earlier.getFullYear()}-${String(earlier.getMonth() + 1).padStart(2, '0')}-${String(earlier.getDate()).padStart(2, '0')}`;
      const later = new Date(today.getTime() + PROJECTION_WINDOW.forwardDays * 86400000);
      const to = `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`;
      const list = occurrences(L, { from, to });
      const grouped = new Map();
      for (const item of list) {
        const bucket = grouped.get(item.date) ?? [];
        bucket.push(item);
        grouped.set(item.date, bucket);
      }
      timetable.days = [...grouped.entries()].map(([date, items]) => ({ date, items }));
    } catch {
      // A malformed schedule must never take the whole projection down.
    }
    return { kind: 'ready', cwd: cwd ?? root, root, dir, tasks, focus: focusRank(tasks), goalProgress: goalProgress(tasks, profile.goals), capacity: capacityPlan(tasks, { focusHoursPerDay: scoring.focusHoursPerDay, days: 7 }), materials, timetable, counts, scoring, colors: profile.colors, profile: { exists: profile.exists, about: profile.about, goals: profile.goals, creed: profile.creed } };
  } catch (error) {
    if (error?.code === 'ENOENT') return { kind: 'inconsistent', cwd: cwd ?? root, root };
    return { kind: 'error', cwd: cwd ?? root, root, message: String(error?.message || error) };
  }
}
