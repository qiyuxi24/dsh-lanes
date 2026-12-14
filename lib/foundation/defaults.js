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

/**
 * The four lanes, in display order. This is the *external* vocabulary — what a
 * tool call, the panel and the prompt all speak. The task file stores a single
 * letter (`A`..`D`) for compactness, but a user never sees that letter: every
 * surface resolves it through `laneId` to one of these words.
 *
 * - `graded`   — a hard judge (exam / submission / external score)
 * - `main`     — the main line (applications / internship)
 * - `creative` — creative work with a real deliverable
 * - `explore`  — no judge at all (tinkering); capped, see EXPLORE_LANE_CAP
 */
export const LANES = Object.freeze(['graded', 'main', 'creative', 'explore']);

/** lane id → the single letter written into a task file. */
const LANE_LETTER = Object.freeze({ graded: 'A', main: 'B', creative: 'C', explore: 'D' });/** single letter (any case) → lane id; the read side of the storage format. */
const LETTER_LANE = Object.freeze({ A: 'graded', B: 'main', C: 'creative', D: 'explore' });

/**
 * Accept a lane id or a legacy single letter (any case) and return the lane id,
 * or `''` for anything else. This is the one place the letter↔word mapping
 * lives, so an old ledger written with `line: A` reads back as `graded`.
 */
export function laneId(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const letter = LETTER_LANE[text.toUpperCase()];
  if (letter) return letter;
  const lower = text.toLowerCase();
  return LANES.includes(lower) ? lower : '';
}

/** Accept a lane id or a legacy letter; return the single letter to store, or `''`. */
export function laneLetter(value) {
  const id = laneId(value);
  return id ? LANE_LETTER[id] : '';
}

/** English display name per lane — the prompt and the snapshot quote these. */
export const LANE_NAME = Object.freeze({
  graded: 'Graded',
  main: 'Main',
  creative: 'Creative',
  explore: 'Explore',
});

/** How many running tasks the `explore` lane (no judge at all) may hold. */
export const EXPLORE_LANE_CAP = 1;

/** Read-only projection window: how far back and forward it looks, in days. */
export const PROJECTION_WINDOW = Object.freeze({ backDays: 120, forwardDays: 180 });

/** Character budgets for text the snapshot quotes back. */
export const TEXT_BUDGET = Object.freeze({ logSummary: 160, progressLine: 80, checkpoint: 240 });

/**
 * The kinds a schedule block (and a task's `kind`) may carry, in display order.
 * This is a vocabulary like `LANES`, so it lives here — the schedule grammar,
 * the task validators and the tool schemas all import it instead of repeating
 * the list.
 */
export const KINDS = Object.freeze(['course', 'meeting', 'exam', 'event', 'block']);

/**
 * Colour roles a profile may override under `## Colors`. Each key is
 * `group.role` (e.g. `lane.A`, `quadrant.q1`). The Host validates overrides
 * against this table; the actual default colours live in the browser half
 * (`client.js`) because colour is a rendering concern, while this list is the
 * single authoritative set of role names the ledger accepts.
 */
export const COLOR_ROLES = Object.freeze({
  status: Object.freeze(['doing', 'todo', 'review', 'blocked']),
  lane: LANES,
  kind: KINDS,
  quadrant: Object.freeze(['q1', 'q2', 'q3', 'q4']),
});

/** Flat list of every valid override key (`status.doing`, `lane.A`, …). */
export const COLOR_ROLE_KEYS = Object.freeze(
  Object.entries(COLOR_ROLES).flatMap(([group, roles]) => roles.map((role) => `${group}.${role}`)),
);

/** Max length of an override value (a theme token or a hex colour). */
export const COLOR_VALUE_MAX = 100;

