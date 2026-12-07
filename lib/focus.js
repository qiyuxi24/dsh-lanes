/**
 * "What should I do next?" — rank open work by how much it matters per hour it
 * costs. The four-quadrant matrix tells you importance vs urgency; this turns
 * the same two derived scores into a short, actionable list by dividing by the
 * remaining effort, so a 20-minute high-value task can outrank a 10-hour one of
 * equal urgency and importance.
 *
 * Pure: it takes the task objects the projection already built and returns a
 * sorted slice. No clock, no ledger read.
 */

function num(value) {
  return Number.isFinite(value) ? value : undefined;
}

export function focusRank(tasks, { limit = 3 } = {}) {
  const cap = Math.max(0, Number.isFinite(limit) ? Math.floor(limit) : 3);
  const rows = (Array.isArray(tasks) ? tasks : [])
    .filter((task) => task && (task.status === 'todo' || task.status === 'doing') && task.matrixHidden !== true)
    .map((task) => {
      const urgency = num(task.urgencyAuto) ?? num(task.urgency) ?? 0;
      const importance = num(task.importanceAuto) ?? num(task.importance) ?? 0;
      const effort = [num(task.effortRemaining), num(task.effortHuman), num(task.effortAi)].find((value) => value !== undefined && value > 0) ?? 1;
      // Weighted by importance so a trivial-but-urgent item cannot top the list,
      // and divided by effort so quick wins rise. Rounded to one decimal.
      const score = Math.round(((importance * urgency) / effort) * 10) / 10;
      return { ...task, focusScore: score, focusEffort: effort, focusUrgency: urgency, focusImportance: importance };
    })
    .sort(
      (a, b) =>
        b.focusScore - a.focusScore ||
        (a.daysLeft ?? Number.POSITIVE_INFINITY) - (b.daysLeft ?? Number.POSITIVE_INFINITY) ||
        String(a.slug).localeCompare(String(b.slug)),
    );
  return rows.slice(0, cap);
}
