/**
 * Task field validation — the coercion rules for the values a task carries.
 *
 * These six functions are the only place a caller's raw input becomes a
 * frontmatter value: repeat rule, dependency graph, Eisenhower score, effort
 * hours, and goal tags. They throw on bad input rather than clamping silently,
 * because a typo that became 0 would misrank the task without a word.
 *
 * Split out of `task-repo.js` (which kept the commands and the file writes) so
 * the rules can be read, and tested, without the CRUD around them.
 */
import { existsSync, readFileSync } from 'node:fs';

import { REPEAT_RULES } from '../primitives/dates.js';
import { fieldValue } from '../foundation/format.js';
import { readProfile } from './profile.js';
import { validGoalId, validSlug } from '../foundation/slug.js';
import { readTask, taskPath } from '../primitives/task-io.js';

/** Normalise a repeat rule: `none`/empty → undefined (omitted), else a known rule. */
export function repeatValue(value) {
  if (value === undefined || value === null) return undefined;
  const rule = String(value).trim().toLowerCase();
  if (!rule || rule === 'none') return undefined;
  if (!REPEAT_RULES.includes(rule)) throw new Error(`repeat must be one of none / ${REPEAT_RULES.join(' / ')}`);
  return rule;
}

/** How an archived slug ended: `completed` only with a real sign-off + evidence, else `dropped`. */
export function archivedOutcome(L, slug) {
  const path = taskPath(L, slug, 'archived');
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  const outcome = fieldValue(text, 'outcome');
  const signoff = fieldValue(text, 'signoff');
  const evidence = fieldValue(text, 'evidence');
  return outcome === 'completed' && signoff && evidence ? 'completed' : 'dropped';
}

export function validateDependency(L, slug, dependsOn, cause) {
  if (cause !== undefined && !['dependency', 'manual'].includes(cause)) throw new Error(`Invalid blocker cause: ${cause}`);
  if (dependsOn === undefined) {
    if (cause === 'dependency') throw new Error('A dependency blocker requires at least one predecessor');
    return cause === undefined ? {} : { blocker_cause: cause };
  }
  if (!Array.isArray(dependsOn) || !dependsOn.length || dependsOn.some((s) => !validSlug(s)) || new Set(dependsOn).size !== dependsOn.length) throw new Error('Invalid predecessor list');
  if (cause === undefined) throw new Error('Predecessors require an explicit blocker cause');
  if (dependsOn.includes(slug)) throw new Error(`Self-dependency: ${slug}`);
  for (const predecessor of dependsOn) {
    if (archivedOutcome(L, predecessor) === 'dropped') throw new Error(`Dropped predecessor: ${predecessor}`);
    if (!readTask(L, predecessor) && archivedOutcome(L, predecessor) !== 'completed') throw new Error(`Unknown predecessor: ${predecessor}`);
  }
  const visiting = new Set();
  const visited = new Set();
  function visit(node) {
    if (visiting.has(node)) throw new Error(`Dependency cycle: ${node}`);
    if (visited.has(node)) return;
    visiting.add(node);
    for (const predecessor of node === slug ? dependsOn : readTask(L, node)?.meta.depends_on || []) visit(predecessor);
    visiting.delete(node);
    visited.add(node);
  }
  visit(slug);
  return { depends_on: dependsOn, blocker_cause: cause };
}

/**
 * A 0–100 score for the Eisenhower axes. Floats are fine (the panel plots a
 * scatter), but anything outside the range is clamped and non-numbers are
 * rejected so a bad value never silently becomes 0.
 */
export function scoreValue(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n)) throw new Error(`${label} must be a number from 0 to 100`);
  return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
}

/** Effort is a duration in focus hours: positive, one decimal, sane ceiling. */
export function hoursValue(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} must be a positive number of hours`);
  return Math.round(Math.min(100000, n) * 10) / 10;
}

/**
 * Goal tags are ids from `profile.md`. When that table already has goals, an
 * unknown id is rejected — a typo must not silently make a task unimportant.
 */
export function goalTagsValue(L, goals) {
  if (goals === undefined) return undefined;
  if (goals === null) return null;
  if (!Array.isArray(goals)) throw new Error('goals must be an array of goal ids');
  const ids = goals.map((g) => String(g).trim()).filter(Boolean);
  if (new Set(ids).size !== ids.length) throw new Error('goals must not repeat an id');
  for (const id of ids) {
    if (!validGoalId(id)) throw new Error(`invalid goal id: ${id}`);
  }
  const table = readProfile(L).goals;
  if (table.length) {
    const known = new Set(table.map((goal) => goal.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length) throw new Error(`unknown goal id(s): ${unknown.join(', ')} (profile.md has: ${[...known].join(', ')})`);
  }
  return ids;
}
