/**
 * Capacity check: will the open work that falls due in the next window fit into
 * the focus hours actually available? It answers the question the countdown
 * board cannot — "this week is over-booked" — by summing remaining effort over
 * the tasks due inside the window and comparing it with `focusHoursPerDay × days`.
 *
 * Pure over the projection's tasks; the clock is injectable for tests.
 */

function effortOf(task) {
  const candidates = [task?.effortRemaining, task?.effortHuman, task?.effortAi];
  for (const value of candidates) {
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 1; // an unestimated task still occupies a nominal hour
}

function isOpen(task) {
  return task && (task.status === 'todo' || task.status === 'doing');
}

export function capacityPlan(tasks, { focusHoursPerDay = 8, days = 7 } = {}) {
  const perDay = Number.isFinite(focusHoursPerDay) && focusHoursPerDay > 0 ? focusHoursPerDay : 8;
  const window = Number.isFinite(days) && days > 0 ? Math.floor(days) : 7;
  const available = Math.round(perDay * window * 10) / 10;
  const items = Array.isArray(tasks) ? tasks : [];

  const due = items.filter((task) => {
    if (!isOpen(task)) return false;
    const left = task.daysLeft;
    // Overdue or due inside the window; an undated task is not counted here
    // (it has no day to compete for, so it cannot over-book this week).
    return Number.isFinite(left) && left < window;
  });

  const load = Math.round(due.reduce((sum, task) => sum + effortOf(task), 0) * 10) / 10;
  const remaining = Math.round((available - load) * 10) / 10;
  const ratio = available > 0 ? Math.round((load / available) * 100) / 100 : 0;

  const byDay = {};
  for (const task of due) {
    const key = task.dueDate ?? (Number.isFinite(task.daysLeft) ? `in-${task.daysLeft}` : 'unknown');
    byDay[key] = Math.round(((byDay[key] ?? 0) + effortOf(task)) * 10) / 10;
  }

  return {
    days: window,
    focusHoursPerDay: perDay,
    available,
    load,
    remaining,
    ratio,
    overload: load > available,
    overBy: load > available ? remaining * -1 : 0,
    count: due.length,
    byDay,
  };
}
