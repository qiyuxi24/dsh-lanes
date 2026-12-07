import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deriveState, layout, LEDGER_DIRS, STATES } from './store.js';
import { parseMilestones, nextMilestone } from './milestones.js';
import { parseDeadline, priorityFor } from './dates.js';
import { PROJECTION_WINDOW } from './defaults.js';
import { readMaterials } from './materials.js';
import { occurrences, readSchedule } from './schedule.js';
import { holidayList } from './holidays.js';
import { urgencyOf } from './urgency.js';
import { dependencyCounts, importanceOf } from './importance.js';
import { focusRank } from './focus.js';
import { goalProgress } from './goal-progress.js';
import { capacityPlan } from './capacity.js';
import { readProfile } from './profile.js';
import { sectionText } from './format.js';

/** Pull scheduling and source-routing fields out of a task's frontmatter. */
function detailSchedule(text) {
  const head = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? '';
  const pick = (key) => {
    const hit = head.match(new RegExp(`^${key}:\\s*["']?(.*?)["']?\\s*$`, 'm'));
    const value = hit ? hit[1].trim() : '';
    return value.replace(/^["']|["']$/g, '');
  };
  const line = pick('line').toUpperCase();
  const deadlineRaw = pick('deadline');
  const parsedDeadline = parseDeadline(deadlineRaw);
  const updated = pick('updated');
  const score = (key) => {
    const raw = pick(key);
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : undefined;
  };
  const hours = (key) => {
    const raw = pick(key);
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const flag = (key, fallback) => {
    const raw = pick(key).toLowerCase();
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  };
  const list = (key) => {
    const raw = pick(key);
    if (!raw) return undefined;
    const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
    const items = inner.split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    return items.length ? items : undefined;
  };
  return {
    line: ['A', 'B', 'C', 'D'].includes(line) ? line : undefined,
    deadline: parsedDeadline?.text,
    dueDate: parsedDeadline?.date,
    dueTime: parsedDeadline?.time,
    matrixHidden: pick('matrixHidden').toLowerCase() === 'true' ? true : undefined,
    judge: pick('judge') || undefined,
    urgency: score('urgency'),
    importance: score('importance'),
    effortHuman: hours('effortHuman'),
    effortAi: hours('effortAi'),
    aiDoable: flag('aiDoable', true),
    goals: list('goals'),
    dependsOn: list('depends_on'),
    sourceSession: pick('sourceSession') || undefined,
    updated: /^\d{4}-\d{2}-\d{2}$/.test(updated) ? updated : undefined,
  };
}

function daysLeft(deadline, now = new Date()) {
  if (!deadline) return undefined;
  const date = String(deadline).slice(0, 10);
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(y, m - 1, d);
  if (Number.isNaN(at.getTime())) return undefined;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((at.getTime() - today.getTime()) / 86400000);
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
  const dir = LEDGER_DIRS.find((name) => existsSync(join(root, name, 'tasks.md')));
  if (!dir) return { kind: 'absent', root, cwd: cwd ?? root };
  const base = join(root, dir);
  try {
    // Task detail files are the single source of truth; deriveState rebuilds the
    // list from them, so a stale tasks.md/todo.md can never fail the projection.
    const state = deriveState(layout(root));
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
    const profile = readProfile({ base });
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
          now,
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
    const materials = readMaterials({ materials: join(base, 'materials') });
    // Course / meeting blocks live beside the ledger, not inside it. They are
    // expanded for a window so the panel can render a week without re-reading
    // the file on every tick.
    let timetable = { termStart: undefined, entries: [], days: [], holidays: [] };
    try {
      const L = { root, dir, base };
      const data = readSchedule(L);
      timetable = { termStart: data.termStart, entries: data.entries, days: [], holidays: holidayList() };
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
