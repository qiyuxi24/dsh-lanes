/**
 * Which host surfaces mounted — route registration status, shared.
 *
 * `todo_doctor` reports this map, and `index.js` fills it in as it mounts the
 * `/lanes/*` routes. It used to be a module-level object in `index.js`, which
 * the tool could read only because both lived in the same file; once the tools
 * moved to `lib/tools/` it had to become an explicit, tiny module rather than a
 * hidden closure variable.
 */

/** Every surface the plugin tries to mount, in registration order. */
export const ROUTE_KEYS = [
  'projection',
  'clientLog',
  'complete',
  'profile',
  'task',
  'taskCreate',
  'templates',
  'init',
  'archive',
  'taskDrop',
  'taskRestore',
  'search',
  'export',
  'ics',
  'backup',
  'resourceProbe',
  'resourcePreview',
  'resourceOpen',
  'section',
  'promptSection',
];

const state = Object.fromEntries(ROUTE_KEYS.map((key) => [key, 'pending']));

/** Mark one surface registered, or failed with the error's message. */
export function recordRoute(key, error) {
  state[key] = error ? `failed: ${String(error?.message ?? error)}` : 'registered';
  if (error) console.error(`[lanes] ${key} registration failed:`, error);
}

/** A snapshot copy, so a caller cannot mutate the state by accident. */
export function routeState() {
  return { ...state };
}
