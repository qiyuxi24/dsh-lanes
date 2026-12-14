/**
 * Goal progress: how far each weighted goal has come, measured over the tasks
 * that link to it. A task counts as done when it is in `review` (the work is
 * finished and only the owner's sign-off remains) or already archived.
 *
 * SMART goals: a goal may carry a `target` (the percent of its linked tasks that
 * should be done to count as met) and a `metric` (a label for what that percent
 * means, e.g. "% 课程通过"). `horizon`, when it is an ISO date, is the deadline and
 * feeds `daysLeft` / `overdue`. Everything here is derived from the task rollup —
 * there is no stored "current value", so the same ledger always reads the same.
 *
 * Pure over the projection's task list; `today` is injectable so a test (or the
 * projection's clock) can pin it.
 */
import { daysUntil } from '../primitives/dates.js';

export function goalProgress(tasks, goals, { today = new Date() } = {}) {
  const list = Array.isArray(goals) ? goals : [];
  const rows = Array.isArray(tasks) ? tasks : [];
  return list.map((goal) => {
    const id = String(goal?.id ?? '');
    const items = rows.filter((task) => Array.isArray(task.goals) && task.goals.includes(id));
    const done = items.filter((task) => task.status === 'review' || task.status === 'archived').length;
    const total = items.length;
    const ratio = total ? Math.round((done / total) * 1000) / 1000 : 0;
    const percent = total ? Math.round((done / total) * 100) : 0;

    const rawTarget = goal?.target;
    const target =
      rawTarget === undefined || rawTarget === null || rawTarget === ''
        ? null
        : Number.isFinite(Number(rawTarget))
          ? Math.max(0, Math.min(100, Math.round(Number(rawTarget) * 10) / 10))
          : null;
    const metric = String(goal?.metric ?? '').trim();
    const horizon = String(goal?.horizon ?? '').trim();
    const daysLeftRaw = daysUntil({ deadline: horizon }, today);
    const daysLeft = daysLeftRaw === undefined ? null : daysLeftRaw;

    // Met means: hit the percent target if one is set, else everything done.
    const met = target !== null ? percent >= target : total > 0 && done === total;
    const overdue = daysLeft !== null && daysLeft < 0 && !met;

    return {
      id,
      title: String(goal?.title ?? id),
      weight: Number.isFinite(goal?.weight) ? goal.weight : 0,
      total,
      done,
      ratio,
      percent,
      target,
      metric,
      horizon,
      daysLeft,
      met,
      overdue,
    };
  });
}
