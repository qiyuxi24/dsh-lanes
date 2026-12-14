/**
 * A task's optional time rules, kept in its body under a `## Schedule` section.
 *
 * The core task model is deliberately wide: any task may carry zero or more
 * time rules, and it may carry none at all. The timetable / week grid is only
 * one *rendering* of those rules, never a required concept — a task with no
 * rules is still a perfectly ordinary task.
 *
 * The line grammar is the same one `_todo/schedule.md` used to own:
 *
 *   - Mon,Wed 08:30-10:10 | 教西A101 | 1-16
 *   - Fri 14:00-15:40 | 教西B203 | even:2-16
 *   - 2026-12-16 10:30-12:30 | 教西B1-203
 *
 * This module only turns a body's section into rules and back; it performs no
 * I/O, so it can sit in L2 and be used by the projection, the tools and tests.
 */
import { sectionText } from '../foundation/format.js';
import { formatRuleLine, parseRuleLine } from '../primitives/schedule-parse.js';

/** Parse the `## Schedule` lines of a task body into time rules (empty when absent). */
export function rulesOf(body) {
  const text = sectionText(String(body ?? ''), 'schedule');
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const rule = parseRuleLine(line);
    if (rule) out.push(rule);
  }
  return out;
}

/** Render time rules as the lines of a `## Schedule` section (heading excluded). */
export function renderRules(rules) {
  return rules.map((rule) => `- ${formatRuleLine(rule)}`).join('\n');
}

/** True when a task body carries at least one time rule. */
export function hasRules(body) {
  return rulesOf(body).length > 0;
}

/**
 * True when a task body carries at least one *weekly* rule — a class slot that
 * repeats every week, as opposed to a one-off dated exam or event. This is what
 * "recurring" means for the four-quadrant board: a dated exam has a real
 * deadline and belongs there, a weekly class does not.
 */
export function hasWeeklyRules(body) {
  return rulesOf(body).some((rule) => rule.when?.kind === 'weekly');
}

/**
 * Turn tool-supplied rule lines into parsed rules.
 *
 * `undefined`/`null` means "leave the section alone" (returns undefined); an
 * array of strings is parsed line by line, and any malformed line throws rather
 * than being silently dropped — a rule the user typed must not vanish.
 */
export function rulesFromLines(lines) {
  if (lines === undefined || lines === null) return undefined;
  if (!Array.isArray(lines)) throw new Error('schedule must be an array of rule lines');
  const out = [];
  for (const raw of lines) {
    const rule = parseRuleLine(`- ${String(raw).trim()}`);
    if (!rule) throw new Error(`invalid schedule rule: "${raw}" (expected "when | place | weeks")`);
    out.push(rule);
  }
  return out;
}
