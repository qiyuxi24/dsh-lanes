import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

// Headless check for the view tabs and the calendar range selection. The panel
// holds interaction state (which tab, which range), so the React shim here has
// to actually re-render on setState — the simpler static shims in the other
// tests cannot drive a click twice.
const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

// The settings surface must exist and talk to the same profile route the tool writes.
assert.match(source, /'data-lanes-settings-open': ''/, 'the panel needs a settings entry point');
assert.match(source, /function SettingsView\(/, 'the settings view is missing');
assert.match(source, /fetch\('\/lanes\/profile'/, 'the settings view must read the profile route');
assert.match(source, /\/lanes\/profile'[\s\S]{0,400}method: 'POST'/, 'the settings view must save through the profile route');

// The entry is a bare gear, not a labelled tab: it must not eat a tab slot.
assert.doesNotMatch(source, /`⚙ \$\{translate\('settings'\)\}`/, 'the settings entry must not be a text tab');
assert.match(source, /'data-lanes-settings-open': ''[\s\S]{0,500}?h\(GearIcon/, 'the settings entry must render the gear icon');
assert.match(source, /title: translate\('settingsTitle'\)[\s\S]{0,120}?'aria-label': translate\('settingsTitle'\)/, 'the gear needs a title and an accessible name');

// Settings replaces the panel surface instead of floating over it: a full page
// with its own back control, not a modal sheet.
assert.match(source, /if \(settingsOpen === true\) \{[\s\S]{0,300}?h\(SettingsView/, 'opening settings must swap the whole panel body');
// Every full-page surface now heads itself through `ViewHeader`, which takes the
// back hook as a prop so the markup keeps `data-lanes-settings-back`. The
// rendered-tree check further down proves the attribute actually lands.
assert.match(source, /backAttr: 'data-lanes-settings-back'/, 'the settings page needs a back control');
assert.match(source, /function ViewHeader\(\{ title, subtitle, onBack, backLabel, backAttr, actions, dataAttr \}\)/, 'the panel needs the one shared view header');
assert.doesNotMatch(source, /style: styles\.overlay/, 'settings must not render as a floating modal any more');
assert.match(source, /style: styles\.settingsPage, 'data-lanes-settings': ''/, 'the settings page is missing its own surface');

// Every stored coefficient is editable, including the three curve coefficients
// that used to be tool-only, plus a reset that stages the Host default.
assert.match(source, /\['urgencyA', 'scoreUrgencyA'\]/, 'curve coefficient urgencyA has no field');
assert.match(source, /\['urgencyB', 'scoreUrgencyB'\]/, 'curve coefficient urgencyB has no field');
assert.match(source, /\['urgencyC', 'scoreUrgencyC'\]/, 'curve coefficient urgencyC has no field');
assert.match(source, /'data-lanes-score-reset': ''/, 'the scoring block needs a reset control');
assert.match(source, /setDefaults\(data\?\.defaults/, 'the page must take the default coefficients from the profile route');

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (at) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
const today = new Date();
const DAY_A = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2));
const DAY_B = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 9));

const slotEntries = [];
const tabTypes = [];
const dictionaries = new Map();
const openedSessions = [];
// 0.3: `sessions` no longer opens a conversation; `uiWorkspace.openSession(id)`
// does. Both are stubbed so the test proves which one the panel picks.
const openedViaSessions = [];
const sessions = { open: async (id) => { openedViaSessions.push(id); } };
const uiWorkspace = { openSession: async (id) => { openedSessions.push(id); } };
let moduleDefinition;

// --- a re-rendering mini React -------------------------------------------
const hookStore = new WeakMap();
let renderingType = null;
let cursor = 0;
let dirty = false;
const pendingEffects = [];

function render(component, props) {
  const savedType = renderingType;
  const savedCursor = cursor;
  renderingType = component;
  cursor = 0;
  try {
    return component(props);
  } finally {
    renderingType = savedType;
    cursor = savedCursor;
  }
}

const React = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children };
  },
  useState(initial) {
    const store = hookStore.get(renderingType) ?? [];
    const index = cursor++;
    if (!(index in store)) {
      store[index] = { value: typeof initial === 'function' ? initial() : initial };
      hookStore.set(renderingType, store);
    } else {
      // A queued setter may have replaced the value since the last render.
      if (store[index].next !== undefined) {
        store[index].value = store[index].next;
        delete store[index].next;
      }
    }
    const slot = store[index];
    const setter = (next) => {
      slot.next = typeof next === 'function' ? next(slot.value) : next;
      dirty = true;
    };
    return [slot.value, setter];
  },
  useEffect(effect) {
    pendingEffects.push(effect);
    return undefined;
  },
  useCallback(callback) {
    return callback;
  },
  useMemo(factory) {
    return factory();
  },
  useRef(initial) {
    const store = hookStore.get(renderingType) ?? [];
    const index = cursor++;
    if (!(index in store)) store[index] = { value: { current: initial } };
    return store[index].value;
  },
};

const locale = {
  register(namespace, id, dictionary) {
    dictionaries.set(`${namespace}:${id}`, dictionary);
    return () => dictionaries.delete(`${namespace}:${id}`);
  },
  bind(namespace) {
    return (key) => dictionaries.get(`${namespace}:en`)?.[key] ?? key;
  },
  getSnapshot() {
    return { active: 'en', revision: 0 };
  },
  subscribe() {
    return () => {};
  },
};

const payload = {
  kind: 'ready',
  root: '/repo',
  counts: { todo: 3 },
  tasks: [
    { slug: 'alpha', description: 'Alpha task', status: 'todo', line: 'graded', deadline: DAY_A, daysLeft: 2, updated: DAY_A, sourceSession: 'session-alpha' },
    { slug: 'beta', description: 'Beta task', status: 'doing', line: 'main', deadline: DAY_B, daysLeft: 9, updated: DAY_B },
    { slug: 'gamma', description: 'Gamma chore', status: 'todo', line: 'explore', updated: '2026-01-05' },
  ],
  timetable: {
    termStart: '2026-09-01',
    entries: [],
    days: [{ date: DAY_A, items: [{ kind: 'course', title: 'Physics lab', start: '08:10', end: '09:50', place: 'B203' }] }],
    holidays: [],
  },
  materials: [
    { date: DAY_A, id: 'M1', title: 'Design notes', target: 'docs/design.md', note: 'From the planning discussion', slug: 'alpha', sourceSession: 'session-material-a', createdAt: `${DAY_A} 10:00:00` },
    { date: DAY_B, id: 'M1', title: 'External specification', target: 'https://example.com/spec', sourceSession: 'session-material-b', createdAt: `${DAY_B} 10:00:00` },
    { date: '2026-01-05', id: 'M1', title: 'Outside range', target: 'notes/old.md', createdAt: '2026-01-05 10:00:00' },
  ],
};

runInNewContext(source, {
  window: {
    __ModuleLoader__: {
      load(definition) {
        moduleDefinition = definition;
      },
    },
    localStorage: { getItem: () => null, setItem() {} },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
  },
  document: { documentElement: { lang: 'en' }, visibilityState: 'visible' },
  fetch: async () => ({ ok: true, json: async () => payload }),
  setInterval: () => 1,
  clearInterval() {},
  AbortController,
  URLSearchParams,
});

assert.ok(moduleDefinition, 'client module did not register');
const plugin = moduleDefinition.factory((name) => (name === 'react' ? React : undefined));

plugin.apply({
  inject(_names, callback) {
    return callback({
      get: (name) => ({ locale, sessions, uiWorkspace, sidebarRightTabs: { register: (d) => (tabTypes.push(d), () => {}) } })[name],
      effect: (effect) => effect(),
    });
  },
  slots: {
    inject(_name, callback) {
      return callback();
    },
    register(options, component) {
      slotEntries.push({ options, component });
      return () => {};
    },
  },
});

const sidebar = slotEntries.find((entry) => entry.options.name === 'sidebar.right.pane.tab');
assert.ok(sidebar, 'sidebar panel registration is missing');
const settingsSection = slotEntries.find((entry) => entry.options.name === 'settings.section');
assert.ok(settingsSection, 'the settings page must also register as a DSH Settings section');
assert.equal(settingsSection.options.id, 'dsh-lanes');
assert.equal(typeof settingsSection.options.label, 'function', 'the section label must be a locale-following thunk');
assert.equal(settingsSection.options.label(), 'Settings');

function flatten(node, out = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => flatten(child, out));
    return out;
  }
  if (node === null || node === undefined) return out;
  if (typeof node !== 'object') {
    out.push(String(node));
    return out;
  }
  if (typeof node.type === 'function') return flatten(render(node.type, node.props), out);
  return flatten(node.children, out);
}

function find(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = find(child, predicate);
      if (hit) return hit;
    }
    return null;
  }
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  if (typeof node.type === 'function') return find(render(node.type, node.props), predicate);
  return find(node.children, predicate);
}

function findAll(node, predicate, out = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => findAll(child, predicate, out));
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  if (predicate(node)) out.push(node);
  if (typeof node.type === 'function') return findAll(render(node.type, node.props), predicate, out);
  return findAll(node.children, predicate, out);
}

// First render subscribes and kicks off the fetch; drain effects, then let the
// promise land, then render again with the ready payload.
let tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();
await new Promise((resolveTick) => setTimeout(resolveTick, 0));
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();

// --- tabs ----------------------------------------------------------------
const tabs = findAll(tree, (node) => node.props?.['data-lanes-tab'] !== undefined);
assert.equal(tabs.length, 3, `expected three view tabs, got ${tabs.length}`);
assert.deepEqual(tabs.map((tab) => tab.props['data-lanes-tab']), ['calendar', 'board', 'matrix']);
assert.equal(flatten(tabs[0]).join(''), 'Calendar');
assert.equal(flatten(tabs[1]).join(''), 'All');
assert.equal(flatten(tabs[2]).join(''), 'Matrix');
assert.equal(tabs[0].props['aria-pressed'], 'true', 'the calendar view button must start pressed');
assert.match(JSON.stringify(tabs[0].props.style), /--dsw-alias-bg-layer-1/, 'the selected tab needs a raised surface');
assert.doesNotMatch(JSON.stringify(tabs[1].props.style), /--dsw-alias-bg-layer-1/, 'the idle tab must stay flat');

// The calendar is the default view: the month grid is on screen on first paint
// and the status sections are not.
assert.ok(find(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined), 'calendar must render as the default view');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-section'] !== undefined).length, 0, 'the default calendar view must not render the status sections');

// --- month / week are one tab, switched in place -------------------------
const modes = findAll(tree, (node) => node.props?.['data-lanes-calendar-mode'] !== undefined);
assert.deepEqual(modes.map((node) => node.props['data-lanes-calendar-mode']), ['month', 'week', 'timeline'], 'the calendar needs month/week/timeline switch');
assert.equal(modes[0].props['aria-pressed'], 'true', 'the month mode must start selected');
modes[1].props.onClick();
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();
assert.ok(find(tree, (node) => node.props?.['data-lanes-week'] !== undefined), 'week mode did not render the timetable');
assert.equal(find(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined), null, 'week mode must replace the month grid, not stack on it');
find(tree, (node) => node.props?.['data-lanes-calendar-mode'] === 'month').props.onClick();
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();
assert.ok(find(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined), 'switching back to month did not restore the grid');

// --- switch to the board view -------------------------------------------
tabs[1].props.onClick();
assert.ok(dirty, 'clicking the board tab did not change state');
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();

assert.ok(find(tree, (node) => node.props?.['data-lanes-section'] === 'todo'), 'board view lost its to-do section');
assert.equal(find(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined), null, 'board view still renders the calendar');

// --- switch to the quadrant matrix view -----------------------------------
find(tree, (node) => node.props?.['data-lanes-tab'] === 'matrix').props.onClick();
assert.ok(dirty, 'clicking the matrix tab did not change state');
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();

const matrixTab = find(tree, (node) => node.props?.['data-lanes-tab'] === 'matrix');
assert.equal(matrixTab.props['aria-pressed'], 'true', 'the matrix view button did not become pressed');
assert.ok(find(tree, (node) => node.props?.['data-lanes-matrix-plot'] !== undefined), 'the matrix plot is missing');
const dots = findAll(tree, (node) => node.props?.['data-lanes-matrix-dot'] !== undefined);
assert.equal(dots.length, 3, `the matrix must plot every active task, got ${dots.length}`);
const quadrantBySlug = Object.fromEntries(dots.map((dot) => [dot.props['data-lanes-matrix-dot'], dot.props['data-lanes-quadrant']]));
// alpha: A lane + 2 days out -> urgent & important; beta: B lane + 9 days -> important only; gamma: D lane, undated -> neither.
assert.deepEqual(quadrantBySlug, { alpha: 'q1', beta: 'q2', gamma: 'q4' }, 'tasks landed in the wrong quadrant');
const counts = findAll(tree, (node) => node.props?.['data-lanes-matrix-count'] !== undefined);
assert.deepEqual(counts.map((c) => c.props['data-lanes-matrix-count']), ['q1', 'q2', 'q3', 'q4'], 'the matrix needs a count per quadrant');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-section'] !== undefined).length, 0, 'the matrix view must not render the status sections');
assert.equal(find(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined), null, 'matrix view still renders the calendar');

// Clicking a dot is a read-only detail: it must not change the ledger.
find(tree, (node) => node.props?.['data-lanes-matrix-dot'] === 'alpha').props.onClick();
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();
const detail = find(tree, (node) => node.props?.['data-lanes-matrix-detail'] !== undefined);
assert.ok(detail, 'clicking a dot did not open its detail card');
assert.equal(detail.props['data-lanes-matrix-detail'], 'alpha', 'the detail card shows the wrong task');
assert.match(flatten(detail).join(' '), /Alpha task/, 'the detail card lost the task title');
assert.ok(find(detail, (node) => node.props?.['data-lanes-matrix-edit'] !== undefined), 'a matrix dot must offer an edit path, not only a read-only card');

// --- open the calendar, pick one day, then extend it with Shift -----------
find(tree, (node) => node.props?.['data-lanes-tab'] === 'calendar').props.onClick();
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();

assert.ok(find(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined), 'calendar tab did not render the month grid');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-section'] !== undefined).length, 0, 'calendar view must not render the board sections');
assert.ok(find(tree, (node) => node.props?.['data-lanes-calendar-hint'] !== undefined), 'the range gesture has no visible hint');

const dayCell = findAll(tree, (node) => node.props?.['data-lanes-day'] === DAY_A);
assert.equal(dayCell.length, 1, 'the dated day is missing from the calendar');
assert.equal(dayCell[0].type, 'button', 'calendar days must be native buttons');
dayCell[0].props.onClick({ shiftKey: false });
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();

const anchorBar = find(tree, (node) => node.props?.['data-lanes-range-bar'] !== undefined);
assert.ok(anchorBar, 'picking one day did not open the agenda header');
assert.match(flatten(anchorBar).join(' '), new RegExp(`${DAY_A}`), 'the agenda must echo the selected day');
const singleRows = findAll(tree, (node) => node.props?.['data-lanes-range-row'] !== undefined);
assert.deepEqual(singleRows.map((row) => row.props['data-lanes-range-row']), ['alpha'], 'a plain click must show only that day’s tasks');
const singlePicked = findAll(tree, (node) => node.props?.['data-lanes-picked'] !== undefined);
assert.equal(singlePicked.length, 1, 'a plain click must highlight exactly one day');
assert.equal(singlePicked[0].props['data-lanes-day'], DAY_A, 'the wrong day is highlighted');
assert.ok(find(dayCell[0], (node) => node.props?.['data-lanes-material-dot'] !== undefined), 'the selected day lost its material marker');
const singleMaterials = findAll(tree, (node) => node.props?.['data-lanes-material-row'] !== undefined);
assert.deepEqual(singleMaterials.map((row) => row.props['data-lanes-material-row']), [`${DAY_A}/M1`], 'a plain click must show only that day’s materials');
assert.match(flatten(singleMaterials[0]).join(' '), /Design notes/, 'the material title is missing');
assert.match(flatten(singleMaterials[0]).join(' '), /docs\/design\.md/, 'the local material path is missing');
const sourceButton = find(singleMaterials[0], (node) => node.props?.['data-lanes-source'] !== undefined);
assert.ok(sourceButton, 'the material source conversation action is missing');
await sourceButton.props.onClick();
assert.deepEqual(openedSessions, ['session-material-a'], 'the source action did not use DSH uiWorkspace.openSession with the stored session id');
assert.deepEqual(openedViaSessions, [], '0.3 prefers uiWorkspace; the legacy sessions.open path must stay unused while it exists');

// A day that has a class must show it: the agenda is not tasks-only.
const courseRows = findAll(tree, (node) => node.props?.['data-lanes-course-row'] !== undefined);
assert.deepEqual(courseRows.map((row) => row.props['data-lanes-course-row']), [`${DAY_A}/Physics lab`], 'the day agenda must list that day’s classes');
assert.match(flatten(courseRows[0]).join(' '), /08:10-09:50/, 'the class time is missing from the agenda');
assert.match(flatten(courseRows[0]).join(' '), /@B203/, 'the class room is missing from the agenda');

const secondCell = find(tree, (node) => node.props?.['data-lanes-day'] === DAY_B);
assert.ok(secondCell, 'the second day is missing from the calendar');
secondCell.props.onClick({ shiftKey: true });
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();

const rangeBar = find(tree, (node) => node.props?.['data-lanes-range-bar'] !== undefined);
assert.ok(rangeBar, 'closing the range dropped the agenda header');
const rangeText = flatten(rangeBar).join(' ');
assert.match(rangeText, new RegExp(`${DAY_A}`), 'the range bar lost the start day');
assert.match(rangeText, new RegExp(`${DAY_B}`), 'the range bar lost the end day');
const rangeRows = findAll(tree, (node) => node.props?.['data-lanes-range-row'] !== undefined);
assert.deepEqual(
  rangeRows.map((row) => row.props['data-lanes-range-row']),
  ['alpha', 'beta'],
  'the range must select the two dated tasks inside it and exclude the undated one',
);
const rangeMaterials = findAll(tree, (node) => node.props?.['data-lanes-material-row'] !== undefined);
assert.deepEqual(
  rangeMaterials.map((row) => row.props['data-lanes-material-row']),
  [`${DAY_A}/M1`, `${DAY_B}/M1`],
  'the range must include both days’ materials and exclude entries outside it',
);
const externalLink = find(rangeMaterials[1], (node) => node.type === 'a');
assert.equal(externalLink.props.href, 'https://example.com/spec');
assert.equal(externalLink.props.target, '_blank');
assert.equal(externalLink.props.rel, 'noreferrer');

// The picked span is painted on every cell between the two clicks.
const picked = findAll(tree, (node) => node.props?.['data-lanes-picked'] !== undefined);
assert.equal(picked.length, 8, `the highlighted span must cover eight days (${DAY_A}..${DAY_B}), got ${picked.length}`);

// Clearing the range returns to the original single-day agenda, not the board.
find(rangeBar, (node) => node.type === 'button' && flatten(node).join('') === 'Single day').props.onClick();
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();
const restoredBar = find(tree, (node) => node.props?.['data-lanes-range-bar'] !== undefined);
assert.match(flatten(restoredBar).join(' '), new RegExp(`${DAY_A}`), 'clearing the range did not restore the original day');
const restoredRows = findAll(tree, (node) => node.props?.['data-lanes-range-row'] !== undefined);
assert.deepEqual(restoredRows.map((row) => row.props['data-lanes-range-row']), ['alpha'], 'returning to one day restored the wrong tasks');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-material-row'] !== undefined).length, 1, 'returning to one day did not restore its material list');
assert.ok(find(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined), 'returning to one day left the calendar view');

// --- the settings page is a full panel surface, not a modal -----------------
const gear = find(tree, (node) => node.props?.['data-lanes-settings-open'] !== undefined);
assert.ok(gear, 'the gear entry point is missing');
assert.equal(flatten(gear).join(''), '', 'the gear must render as an icon with no text label');
gear.props.onClick();
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();

assert.ok(find(tree, (node) => node.props?.['data-lanes-settings'] !== undefined), 'the gear did not open the settings page');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-tab'] !== undefined).length, 0, 'the settings page must replace the tabs, not sit beside them');
// Rendering the page runs its load effect; drain it so the form leaves the
// loading state before we inspect the fields.
for (const effect of pendingEffects.splice(0)) effect();
await new Promise((resolveTick) => setTimeout(resolveTick, 0));
tree = render(sidebar.component, { sessionId: 'session-tabs' });

// Goals are their own tab, not flattened beside the coefficients.
assert.ok(find(tree, (node) => node.props?.['data-lanes-goal-add'] !== undefined), 'the goals tab must show the add-goal control');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-score'] !== undefined).length, 0, 'goals must be a tab, not flattened with the scoring coefficients');
const settingsTabs = findAll(tree, (node) => node.props?.['data-lanes-settings-tab'] !== undefined);
assert.deepEqual(settingsTabs.map((node) => node.props['data-lanes-settings-tab']), ['goals', 'scoring', 'appearance', 'behavior', 'data'], 'the settings page needs five tabs');

// Scoring tab: every stored coefficient, including the three curve values.
find(tree, (node) => node.props?.['data-lanes-settings-tab'] === 'scoring').props.onClick();
assert.ok(dirty, 'switching the settings tab did not change state');
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
const scoreKeys = findAll(tree, (node) => node.props?.['data-lanes-score'] !== undefined).map((node) => node.props['data-lanes-score']);
assert.deepEqual(
  scoreKeys,
  ['goalFactor', 'leverageMax', 'unlinked', 'urgentAt', 'importantAt', 'focusHoursPerDay', 'urgencyA', 'urgencyB', 'urgencyC'],
  'every stored coefficient needs a field on the scoring tab',
);

// Behaviour tab: the prompt-injection, snapshot and deadline-alarm switches.
find(tree, (node) => node.props?.['data-lanes-settings-tab'] === 'behavior').props.onClick();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
const toggles = findAll(tree, (node) => node.props?.['data-lanes-behavior-toggle'] !== undefined);
assert.deepEqual(toggles.map((node) => node.props['data-lanes-behavior-toggle']), ['injectPrompt', 'includeSnapshot', 'deadlineAlarm'], 'the behaviour tab must expose the three switches');
assert.ok(find(tree, (node) => node.props?.['data-lanes-behavior-max'] !== undefined), 'the snapshot character cap field is missing');
assert.ok(find(tree, (node) => node.props?.['data-lanes-behavior-alarm-days'] !== undefined), 'the alarm look-ahead field is missing');
toggles[0].props.onChange({ target: { checked: false } });
assert.ok(dirty, 'flipping a switch must stage a change');

// Appearance tab: one row per colour role across the four groups (4+4+5+4 = 17).
find(tree, (node) => node.props?.['data-lanes-settings-tab'] === 'appearance').props.onClick();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
const colorRows = findAll(tree, (node) => node.props?.['data-lanes-color'] !== undefined);
assert.equal(colorRows.length, 17, 'the appearance tab must list every colour role');
assert.ok(find(tree, (node) => node.props?.['data-lanes-color-token'] !== undefined), 'each colour row needs a token dropdown');
assert.ok(find(tree, (node) => node.props?.['data-lanes-color-reset'] !== undefined), 'each colour row needs a reset control');

const back = find(tree, (node) => node.props?.['data-lanes-settings-back'] !== undefined);
assert.ok(back, 'the settings page has no back control');
back.props.onClick();
for (const effect of pendingEffects.splice(0)) effect();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-tabs' });
for (const effect of pendingEffects.splice(0)) effect();
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-tab'] !== undefined).length, 3, 'the back control did not restore the three view tabs');
assert.equal(find(tree, (node) => node.props?.['data-lanes-settings'] !== undefined), null, 'the settings page did not close');

console.log('✓ task-first tabs, recent ordering, day agenda, Shift-range selection and the tabbed settings surface passed');
