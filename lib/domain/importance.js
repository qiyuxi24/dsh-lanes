/**
 * Derived importance — the "how much does it matter" axis of the matrix.
 *
 * It is deliberately a **policy**, not a measurement: no model call, no
 * embedding, no network. Given the same ledger facts it returns the same
 * number, today or next month, so importance cannot drift between sessions or
 * when a model is upgraded. The inputs are all time-invariant: the lane, the
 * owner-declared goal table (`profile.md`), which goals a task is linked to, and
 * how many other tasks wait on it.
 *
 * The goal table is the primary judge, per the owner's own words: different
 * people weight things differently, and the long-term plan is the criterion.
 * A task inherits the highest weight among the goals it serves; depending on
 * several goals does not dilute it. Deadline pressure is NOT an input — that is
 * urgency's job, and mixing them would collapse the two axes into one.
 */
import { DEFAULT_SCORING, laneId } from '../foundation/defaults.js';

export const IMPORTANCE_MODEL = 'goals-v1';
const LANE_BASE = { graded: 80, main: 64, creative: 46, explore: 24 };

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));
const round1 = (n) => Math.round(n * 10) / 10;

/**
 * For every task, how many other tasks depend on it (directly or through a
 * chain). A blocker that unblocks three things is more important than an
 * identical leaf. Cycles are tolerated — a node is counted once.
 */
export function dependencyCounts(tasks) {
  const reverse = new Map();
  for (const task of tasks) {
    for (const predecessor of task.dependsOn ?? []) {
      const bucket = reverse.get(predecessor) ?? [];
      bucket.push(task.slug);
      reverse.set(predecessor, bucket);
    }
  }
  const counts = {};
  for (const task of tasks) {
    const visited = new Set();
    const stack = [...(reverse.get(task.slug) ?? [])];
    while (stack.length) {
      const slug = stack.pop();
      if (visited.has(slug)) continue;
      visited.add(slug);
      for (const next of reverse.get(slug) ?? []) if (!visited.has(next)) stack.push(next);
    }
    counts[task.slug] = visited.size;
  }
  return counts;
}

/**
 * @param {{goals?: Array<{id:string,title:string,weight:number}>, taskGoals?: string[], line?: string, dependents?: number}} input
 * @returns {{score:number, leverage:number, model:string, goal?:string, why:string}}
 */
export function importanceOf({ goals, taskGoals, line, dependents = 0, scoring } = {}) {
  const config = { ...DEFAULT_SCORING, ...(scoring && typeof scoring === 'object' ? scoring : {}) };
  const leverage = round1(config.leverageMax * (1 - Math.exp(-Math.max(0, dependents) / 2)));
  const tags = Array.isArray(taskGoals) ? taskGoals : [];
  const table = Array.isArray(goals) ? goals : [];

  if (!table.length) {
    const base = LANE_BASE[laneId(line)] ?? 50;
    return {
      score: clamp(base + leverage),
      leverage,
      model: 'lane-fallback',
      why: `no profile.md — lane ${laneId(line) || '—'} ${base} + downstream ${leverage}`,
    };
  }
  if (!tags.length) {
    return {
      score: clamp(config.unlinked + leverage),
      leverage,
      model: IMPORTANCE_MODEL,
      why: `not linked to any goal + downstream ${leverage}`,
    };
  }
  const byId = new Map(table.map((goal) => [goal.id, goal]));
  const matched = tags.map((id) => byId.get(id)).filter(Boolean);
  if (!matched.length) {
    return {
      score: clamp(config.unlinked + leverage),
      leverage,
      model: IMPORTANCE_MODEL,
      why: `linked goals are not in profile.md + downstream ${leverage}`,
    };
  }
  const top = matched.reduce((best, goal) => (goal.weight > best.weight ? goal : best));
  const score = clamp(config.goalFactor * top.weight + leverage);
  return {
    score,
    leverage,
    model: IMPORTANCE_MODEL,
    goal: top.id,
    why: `${top.id} ${top.weight} ×${config.goalFactor} + downstream ${leverage}`,
  };
}
