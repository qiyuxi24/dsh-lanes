/**
 * Task slugs — the one rule for what a task may be called.
 *
 * A slug is a file name: it must start with a letter or digit, then letters,
 * digits and hyphens only, and stay short enough to be a real file name. A bare
 * `-lead` or a 300-character slug used to create a task that could never be
 * renamed, or blew up with a raw ENOENT.
 *
 * This lives at L0 because four layers ask the question: the task repository
 * (L3), a materials reference (L2), the deadline alarm (L2) and the panel routes
 * (L4). Each used to carry its own copy of the regex — one of them silently
 * dropped the length limit — so a tightening in one place did not reach the
 * others.
 */

/** The longest slug we accept; a file name beyond this fights Windows' path limit. */
export const SLUG_MAX = 100;

const PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** True when `slug` is a usable task slug. Accepts only a string. */
export function validSlug(slug) {
  return typeof slug === 'string' && slug.length <= SLUG_MAX && PATTERN.test(slug);
}

/** Coerce then validate: what a route does with an untrusted payload field. */
export function validSlugLike(value) {
  return validSlug(String(value ?? '').trim());
}

/**
 * For goal ids, which share the slug shape but are never file names — no length
 * rule, because a goal id is only ever a key in `profile.md`.
 */
export function validGoalId(id) {
  return typeof id === 'string' && PATTERN.test(id);
}
