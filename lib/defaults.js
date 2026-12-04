/**
 * One home for every default the plugin ships with.
 *
 * The same numbers are needed in several layers — the profile parser fills them
 * in, the store renders a snapshot when no profile exists, the Host assembles
 * the prompt section, and the derived importance/urgency models fall back when
 * a caller passes no scoring. Keeping them here means a value changes once, and
 * a missing profile can never disagree with a freshly written one.
 */

/** Behaviour switches stored under `## Behavior` in `profile.md`. */
export const DEFAULT_BEHAVIOR = Object.freeze({
  injectPrompt: true,
  includeSnapshot: true,
  deadlineAlarm: true,
  alarmDays: 7,
  maxSnapshotChars: 4000,
});

/** Validation window per behaviour switch (`[min, max]`). */
export const BEHAVIOR_RANGES = Object.freeze({
  alarmDays: [0, 30],
  maxSnapshotChars: [200, 20000],
});

/** Every coefficient the matrix and the urgency curve use. */
export const DEFAULT_SCORING = Object.freeze({
  goalFactor: 0.85,
  leverageMax: 15,
  unlinked: 20,
  urgentAt: 50,
  importantAt: 50,
  focusHoursPerDay: 8,
  urgencyA: 2.2,
  urgencyB: 1.6,
  urgencyC: 0.6,
});

/** Validation window per scoring coefficient (`[min, max]`). */
export const SCORING_RANGES = Object.freeze({
  goalFactor: [0, 1],
  leverageMax: [0, 100],
  unlinked: [0, 100],
  urgentAt: [0, 100],
  importantAt: [0, 100],
  focusHoursPerDay: [1, 24],
  urgencyA: [0, 10],
  urgencyB: [0, 10],
  urgencyC: [-10, 10],
});

/** Deadline-derived priority ladder: within N days → P1, then P2. */
export const PRIORITY_LADDER = Object.freeze({ p1Days: 2, p2Days: 7 });

/** How many running tasks rail D (no judge at all) may hold. */
export const D_RAIL_CAP = 1;

/** Read-only projection window: how far back and forward it looks, in days. */
export const PROJECTION_WINDOW = Object.freeze({ backDays: 120, forwardDays: 180 });

/** Character budgets for text the snapshot quotes back. */
export const TEXT_BUDGET = Object.freeze({ logSummary: 160, progressLine: 80, checkpoint: 240 });

