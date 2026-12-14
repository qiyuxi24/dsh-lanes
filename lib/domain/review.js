import { LANES, laneId } from '../foundation/defaults.js';

// Periodic review: a pure aggregator over the ledger's own records.
//
// Inputs are the shapes the store already exposes — active task metas, archived
// delivery rows (listArchived), and log entries (readLog) — plus the goal table.
// Nothing here touches the filesystem or the host: buildReview is total on its
// arguments, so a caller can point it at any window and a test can drive it with
// literal fixtures. The narrative (weekly / annual report) is written by the
// agent from this structured data; this module only counts.

const DAY_MS = 86400000;

/** YYYY-MM-DD from a date, a deadline string, or a full local stamp. */
export function dayKey(value) {
  const s = String(value ?? '').trim();
  if (!s) return '';
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return m ? m[1] : '';
}

function dayNumber(key) {
  return Date.parse(`${key}T00:00:00Z`) / DAY_MS;
}

/** Shift a YYYY-MM-DD day by `delta` days (UTC arithmetic, so DST-safe). */
export function shiftDay(key, delta) {
  return new Date((dayNumber(key) + delta) * DAY_MS).toISOString().slice(0, 10);
}

const lineOf = (meta) => laneId(meta?.line);
const goalsOf = (meta) => (Array.isArray(meta?.goals) ? meta.goals.map((g) => String(g)) : []);

function brief(meta) {
  return {
    slug: String(meta?.slug ?? ''),
    title: String(meta?.title ?? meta?.slug ?? ''),
    line: lineOf(meta),
    goals: goalsOf(meta),
    status: String(meta?.status ?? ''),
    deadline: String(meta?.deadline ?? ''),
    updated: String(meta?.updated ?? ''),
  };
}

function actionOf(text) {
  const m = /^(todo_[a-z_]+|lanes_[a-z_]+)/.exec(String(text ?? '').trim());
  return m ? m[1] : 'other';
}

/**
 * @param {object} input
 * @param {Array}  input.tasks    active task records ({ meta }) or bare metas
 * @param {Array}  input.archived rows from listArchived (outcome / completedOn / archived / goals)
 * @param {Array}  input.log      entries from readLog ({ time, text })
 * @param {Array}  input.goals    rows from profile goals ({ id, title, weight })
 * @param {string} [input.now]    YYYY-MM-DD "today" (default: caller's local day)
 * @param {number} [input.days]   trailing window length, default 7
 */
export function buildReview({ tasks = [], archived = [], log = [], goals = [], now, days = 7 } = {}) {
  const span = Math.max(1, Math.min(366, Number.isFinite(Number(days)) ? Math.trunc(Number(days)) : 7));
  const to = dayKey(now) || dayKey(new Date().toISOString());
  const from = shiftDay(to, -(span - 1));
  const inWindow = (value) => {
    const k = dayKey(value);
    return Boolean(k) && k >= from && k <= to;
  };

  const metas = tasks.map((t) => t?.meta ?? t).filter((m) => m && typeof m === 'object' && m.slug);

  const completedRows = archived.filter((r) => String(r.outcome ?? '').toLowerCase().startsWith('completed'));
  const droppedRows = archived.filter((r) => String(r.outcome ?? '').toLowerCase().startsWith('dropped'));

  const completed = completedRows
    .filter((r) => inWindow(r.completedOn || r.archived))
    .map((r) => ({ ...brief(r), date: dayKey(r.completedOn || r.archived) }));
  const dropped = droppedRows
    .filter((r) => inWindow(r.completedOn || r.archived))
    .map((r) => ({ ...brief(r), date: dayKey(r.completedOn || r.archived) }));

  // Creation is only in the log (a task file carries no created stamp).
  const createdMap = new Map();
  for (const entry of log) {
    if (!inWindow(entry?.time)) continue;
    const m = /^todo_add\s+(\S+)/.exec(String(entry.text ?? ''));
    if (!m) continue;
    const slug = m[1];
    if (!createdMap.has(slug)) createdMap.set(slug, dayKey(entry.time));
  }
  const created = [...createdMap.entries()].map(([slug, date]) => ({ slug, date }));

  const open = metas.filter((m) => m.status !== 'review');
  const doing = metas.filter((m) => m.status === 'doing');
  const blocked = metas.filter((m) => m.status === 'blocked');
  const overdue = open.filter((m) => {
    const k = dayKey(m.deadline);
    return k && k < to;
  });
  const dueSoon = open.filter((m) => {
    const k = dayKey(m.deadline);
    return k && k >= to && k <= shiftDay(to, span - 1);
  });
  const stalled = doing.filter((m) => {
    const k = dayKey(m.updated);
    return k && dayNumber(to) - dayNumber(k) >= 7;
  });

  const byDay = [];
  for (let i = 0; i < span; i += 1) {
    const date = shiftDay(from, i);
    byDay.push({
      date,
      completed: completed.filter((c) => c.date === date).length,
      dropped: dropped.filter((c) => c.date === date).length,
      created: created.filter((c) => c.date === date).length,
    });
  }

  const byLane = {};
  for (const lane of LANES) {
    byLane[lane] = {
      completed: completed.filter((c) => c.line === lane).length,
      active: metas.filter((m) => lineOf(m) === lane).length,
    };
  }

  const byGoal = (Array.isArray(goals) ? goals : []).map((g) => ({
    id: String(g.id ?? ''),
    title: String(g.title ?? ''),
    weight: Number.isFinite(Number(g.weight)) ? Number(g.weight) : null,
    completed: completed.filter((c) => goalsOf(c).includes(String(g.id))).length,
    active: metas.filter((m) => goalsOf(m).includes(String(g.id))).length,
  }));

  const actionCounts = new Map();
  let logEntries = 0;
  for (const entry of log) {
    if (!inWindow(entry?.time)) continue;
    logEntries += 1;
    const key = actionOf(entry.text);
    actionCounts.set(key, (actionCounts.get(key) || 0) + 1);
  }
  const activity = [...actionCounts.entries()]
    .map(([action, count]) => ({ action, count }))
    .sort((a, b) => b.count - a.count || a.action.localeCompare(b.action));

  return {
    window: { from, to, days: span },
    summary: {
      completed: completed.length,
      dropped: dropped.length,
      created: created.length,
      active: metas.length,
      doing: doing.length,
      blocked: blocked.length,
      overdue: overdue.length,
      dueSoon: dueSoon.length,
      stalled: stalled.length,
      logEntries,
    },
    completed,
    dropped,
    created,
    overdue: overdue.map(brief),
    dueSoon: dueSoon.map(brief),
    stalled: stalled.map(brief),
    byDay,
    byLane,
    byGoal,
    activity,
  };
}
