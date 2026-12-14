/**
 * SMART readiness — is a task well-formed enough to actually start?
 *
 * Five criteria, computed ONLY from facts already on the task (never a stored
 * score, never a model call), so the same ledger always reads the same number —
 * the same derived-not-chosen policy as urgency and importance:
 *
 *   S specific   — a description, acceptance criteria, or subtasks beyond the title
 *   M measurable — acceptance criteria or at least one milestone
 *   A achievable — an effort estimate (`effortHuman` > 0)
 *   R relevant   — linked to a goal in `profile.md` (the lane stands in without a table)
 *   T time-bound — a deadline; the `explore` lane is exempt by design (no judge, no deadline)
 *
 * Advisory only: it reports what a task still lacks, it never blocks a write.
 */
import { laneId } from '../foundation/defaults.js';

const CRITERIA = ['specific', 'measurable', 'achievable', 'relevant', 'timeBound'];

/**
 * @param {{line?:string, description?:string, acceptance?:string, subtasks?:unknown[],
 *   milestones?:unknown[], effortHuman?:number|string, deadline?:string, goals?:string[]}} task
 * @param {{hasGoalTable?:boolean}} opts  whether `profile.md` carries any goals to link against
 * @returns {{criteria:Record<string,boolean>, missing:string[], score:number, total:number, explore:boolean}}
 */
export function readinessOf(task = {}, { hasGoalTable = false } = {}) {
  const t = task && typeof task === 'object' ? task : {};
  const line = laneId(t.line);
  const description = String(t.description ?? '').trim();
  // The scaffold seeds an empty acceptance bullet (`- `) and one blank subtask
  // row; a criterion is only met by real text, so strip empty bullets first.
  const acceptance = String(t.acceptance ?? '')
    .split(/\r?\n/)
    .map((row) => row.replace(/^\s*(?:[-*+]|\d+\.)\s*/, '').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
  const subtasks = (Array.isArray(t.subtasks) ? t.subtasks : [])
    .map((item) => (typeof item === 'string' ? item : String(item?.text ?? '')))
    .filter((text) => text.trim());
  const milestones = (Array.isArray(t.milestones) ? t.milestones : []).filter(
    (item) => String(item?.title ?? '').trim(),
  );
  const goals = Array.isArray(t.goals) ? t.goals : [];
  const effortHuman = Number(t.effortHuman);
  const deadline = String(t.deadline ?? '').trim();
  const explore = line === 'explore';

  const criteria = {
    specific: Boolean(description || acceptance || subtasks.length),
    measurable: Boolean(acceptance || milestones.length),
    achievable: Number.isFinite(effortHuman) && effortHuman > 0,
    // Without a goal table the lane is the only relevance signal the ledger has.
    relevant: hasGoalTable ? goals.length > 0 : Boolean(line),
    // The explore lane deliberately has no judge or deadline; do not fault it.
    timeBound: explore ? true : Boolean(deadline),
  };
  const missing = CRITERIA.filter((key) => !criteria[key]);
  return { criteria, missing, score: CRITERIA.length - missing.length, total: CRITERIA.length, explore };
}
