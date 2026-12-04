/**
 * Urgency model for the Eisenhower matrix.
 *
 * Urgency is not a stored opinion any more: it comes from how much work is left
 * and how much time is left, in focus hours. Two estimates describe the work —
 * `effortHuman` (hours a person needs to do or learn it) and `effortAi` (hours a
 * capable agent needs on its own) — and their weight shifts with the remaining
 * time: while time is ample the human path dominates, and as the remaining
 * budget closes in on the human effort the AI path takes over. A smooth sigmoid
 * blend keeps it continuous, with no piecewise jumps.
 *
 *   p   = σ(b · ln(R / H))        weight on doing it yourself
 *   M   = p·H + (1 − p)·A         expected wall-clock effort actually spent
 *   u   = 100 · σ(a · ln(M / R) + c)
 *
 * A task that an agent cannot do at all (`aiDoable: false`, e.g. an exam or a
 * viva) has no AI shortcut, so A collapses to H and the curve falls back to the
 * pure human one.
 *
 * Everything is expressed in focus hours: a day yields `FOCUS_HOURS_PER_DAY`
 * usable hours, not 24.
 */

import { DEFAULT_SCORING } from './defaults.js';

export const FOCUS_HOURS_PER_DAY = DEFAULT_SCORING.focusHoursPerDay;
export const TUNING = { a: DEFAULT_SCORING.urgencyA, b: DEFAULT_SCORING.urgencyB, c: DEFAULT_SCORING.urgencyC };

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Local end of the deadline day, in ms. */
function deadlineEnd(deadline) {
  const [y, m, d] = String(deadline).split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}

/**
 * Remaining focus hours between `now` and the deadline. A full remaining day
 * contributes FOCUS_HOURS_PER_DAY; a partial day contributes at most that too.
 * Negative when the deadline has passed.
 */
export function focusHoursUntil(deadline, now = new Date(), perDay = FOCUS_HOURS_PER_DAY) {
  const calendarHours = (deadlineEnd(deadline) - now.getTime()) / 3600000;
  if (calendarHours <= 0) return calendarHours;
  const wholeDays = Math.floor(calendarHours / 24);
  const rest = calendarHours - wholeDays * 24;
  return wholeDays * perDay + Math.min(rest, perDay);
}

/**
 * @returns {{ score: number, overdue: boolean, remaining: number, expected: number } | undefined}
 *   undefined when there is not enough information (no deadline or no human effort).
 */
export function urgencyOf({ deadline, effortHuman, effortAi, aiDoable = true, now = new Date(), perDay = FOCUS_HOURS_PER_DAY, tuning = TUNING } = {}) {
  const H = Number(effortHuman);
  if (!deadline || !Number.isFinite(H) || H <= 0) return undefined;
  const R = focusHoursUntil(deadline, now, perDay);
  if (R <= 0) return { score: 100, overdue: true, remaining: R, expected: H };
  const A = aiDoable === false || !Number.isFinite(Number(effortAi)) || Number(effortAi) <= 0 ? H : Number(effortAi);
  const p = sigmoid(tuning.b * Math.log(R / H));
  const expected = p * H + (1 - p) * A;
  const score = 100 * sigmoid(tuning.a * Math.log(expected / R) + tuning.c);
  return { score: Math.round(clamp(score, 1, 99) * 10) / 10, overdue: false, remaining: R, expected };
}
