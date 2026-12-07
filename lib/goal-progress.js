/**
 * Goal progress: how far each weighted goal has come, measured over the tasks
 * that link to it. A task counts as done when it is in `review` (the work is
 * finished and only the owner's sign-off remains) or already archived.
 *
 * Pure over the projection's task list; no clock, no ledger read.
 */
export function goalProgress(tasks, goals) {
  const list = Array.isArray(goals) ? goals : [];
  const rows = Array.isArray(tasks) ? tasks : [];
  return list.map((goal) => {
    const id = String(goal?.id ?? '');
    const items = rows.filter((task) => Array.isArray(task.goals) && task.goals.includes(id));
    const done = items.filter((task) => task.status === 'review' || task.status === 'archived').length;
    return {
      id,
      title: String(goal?.title ?? id),
      weight: Number.isFinite(goal?.weight) ? goal.weight : 0,
      total: items.length,
      done,
      ratio: items.length ? Math.round((done / items.length) * 1000) / 1000 : 0,
    };
  });
}
