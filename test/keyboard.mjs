import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

// Headless check for the month grid's keyboard model (WAI-ARIA grid with a
// roving tabindex), the month picker popover, the "+N" overflow marker and
// the relative day label. Focus moves with the arrow keys but selection only
// changes on Enter/Space, so the shim has to replay setState across renders.
const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (at) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
const today = new Date();
const TODAY = keyOf(today);
const DAY_A = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2));
const DAY_B = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 9));
const MONTHS = 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec'.split(',');

const slotEntries = [];
const dictionaries = new Map();
let moduleDefinition;

// --- a re-rendering mini React -------------------------------------------
const hookStore = new WeakMap();
let renderingType = null;
let cursor = 0;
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
    } else if (store[index].next !== undefined) {
      store[index].value = store[index].next;
      delete store[index].next;
    }
    const slot = store[index];
    const setter = (next) => {
      slot.next = typeof next === 'function' ? next(slot.value) : next;
    };
    return [slot.value, setter];
  },
  useEffect(effect) {
    pendingEffects.push(effect);
  },
  useCallback(callback) {
    return callback;
  },
  useMemo(factory) {
    return factory();
  },
  useRef(initial) {
    const store = hookStore.get(renderingType) ?? [];
    hookStore.set(renderingType, store);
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
  counts: { todo: 5 },
  tasks: [
    { slug: 'alpha', description: 'Alpha task', status: 'todo', line: 'A', deadline: DAY_A, daysLeft: 2, updated: DAY_A },
    { slug: 'beta', description: 'Beta task', status: 'todo', line: 'B', deadline: DAY_A, daysLeft: 2, updated: DAY_A },
    { slug: 'gamma', description: 'Gamma task', status: 'todo', line: 'C', deadline: DAY_A, daysLeft: 2, updated: DAY_A },
    { slug: 'delta', description: 'Delta task', status: 'todo', line: 'D', deadline: DAY_A, daysLeft: 2, updated: DAY_A },
    { slug: 'epsilon', description: 'Epsilon task', status: 'doing', line: 'B', deadline: DAY_B, daysLeft: 9, updated: DAY_B },
  ],
  materials: [],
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
      get: (name) => ({ locale, sessions: {}, sidebarRightTabs: { register: () => () => {} } })[name],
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

function flatten(node, out = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => flatten(child, out));
    return out;
  }
  if (node === undefined || node === null) return out;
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

let tree = render(sidebar.component, { sessionId: 'session-keyboard' });
for (const effect of pendingEffects.splice(0)) effect();
await new Promise((resolveTick) => setTimeout(resolveTick, 0));

// One pass renders with the queued state, a second pass settles effects that
// set state themselves (the focus sync after a selection change).
function settle() {
  for (let pass = 0; pass < 2; pass += 1) {
    tree = render(sidebar.component, { sessionId: 'session-keyboard' });
    for (const effect of pendingEffects.splice(0)) effect();
  }
}
settle();

const cells = () => findAll(tree, (node) => node.props?.['data-rails-day'] !== undefined);
const tabbables = () => cells().filter((cell) => cell.props.tabIndex === 0);
const agendaRel = () => find(tree, (node) => node.props?.['data-rails-agenda-rel'] !== undefined);
const grid = () => find(tree, (node) => node.props?.role === 'grid');
const keyEvent = (key, shiftKey = false) => ({ key, shiftKey, prevented: false, preventDefault() { this.prevented = true; } });

// --- grid semantics --------------------------------------------------------
assert.equal(grid()?.props.role, 'grid', 'the month grid must expose role="grid"');
assert.equal(grid().props['aria-colcount'], '7', 'the grid must declare seven columns');
assert.match(grid().props['aria-label'], new RegExp(`${MONTHS[today.getMonth()]} ${today.getFullYear()}`), 'the grid must be labelled with the visible month');
const rows = findAll(tree, (node) => node.props?.role === 'row');
assert.equal(rows.length, Math.ceil(cells().length / 7) + 1, 'every week plus the weekday header must be a row');
assert.equal(findAll(tree, (node) => node.props?.role === 'columnheader').length, 7, 'weekday headers must be column headers');
assert.ok(cells().every((cell) => cell.type === 'button' && cell.props.role === 'gridcell'), 'day cells must be gridcell buttons');

// Roving tabindex: today starts as the single tab stop.
assert.equal(tabbables().length, 1, `exactly one cell may be tabbable, got ${tabbables().length}`);
assert.equal(tabbables()[0].props['data-rails-day'], TODAY, 'today must hold the grid focus on first paint');
assert.ok(cells().filter((cell) => cell.props.tabIndex === -1).length === cells().length - 1, 'every other cell must be skipped by Tab');

// The agenda heading names the selected day relative to today.
assert.equal(agendaRel() && flatten(agendaRel()).join(''), 'Today', 'the agenda heading must say the selected day is today');

// A day with four tasks shows two dots and "+2" instead of hiding the rest.
const busy = cells().find((cell) => cell.props['data-rails-day'] === DAY_A);
const more = find(busy, (node) => node.props?.['data-rails-more'] !== undefined);
assert.ok(more, 'a day with more tasks than dots must show an overflow marker');
assert.equal(flatten(more).join(''), '+2', 'the overflow marker must count the hidden tasks');
assert.equal(findAll(busy, (node) => node.props.style?.width === '4px' && node.props.style?.borderRadius === '50%').length, 2, 'an overflowing day keeps exactly two dots');

// --- arrows move focus, not selection --------------------------------------
const start = tabbables()[0];
const right = keyEvent('ArrowRight');
start.props.onKeyDown(right);
assert.equal(right.prevented, true, 'arrow keys must be swallowed by the grid');
settle();
assert.equal(tabbables()[0].props['data-rails-day'], keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)), 'ArrowRight moves focus one day');
assert.equal(agendaRel() && flatten(agendaRel()).join(''), 'Today', 'moving focus must not change the selection');

const down = tabbables()[0];
down.props.onKeyDown(keyEvent('ArrowDown'));
settle();
assert.equal(tabbables()[0].props['data-rails-day'], keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 8)), 'ArrowDown moves focus one week');

// End jumps to Sunday of the focused week; Home returns to Monday.
tabbables()[0].props.onKeyDown(keyEvent('End'));
settle();
const sunday = new Date(`${tabbables()[0].props['data-rails-day']}T00:00:00`);
assert.equal(sunday.getDay(), 0, 'End must land on Sunday of the week');
tabbables()[0].props.onKeyDown(keyEvent('Home'));
settle();
const monday = new Date(`${tabbables()[0].props['data-rails-day']}T00:00:00`);
assert.equal(monday.getDay(), 1, 'Home must land on Monday of the week');

// PageDown moves a month and keeps the day-of-month, clamped to the month end.
tabbables()[0].props.onKeyDown(keyEvent('PageDown'));
settle();
const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
const expectedDay = Math.min(monday.getDate(), new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate());
assert.equal(tabbables()[0].props['data-rails-day'], keyOf(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), expectedDay)), 'PageDown keeps the day, clamped');
assert.match(grid().props['aria-label'], new RegExp(`${MONTHS[nextMonth.getMonth()]} ${nextMonth.getFullYear()}`), 'the grid must follow the focus into the next month');

// Shift+PageUp moves a year back from there.
tabbables()[0].props.onKeyDown(keyEvent('PageUp', true));
settle();
assert.match(grid().props['aria-label'], new RegExp(`${MONTHS[nextMonth.getMonth()]} ${nextMonth.getFullYear() - 1}`), 'Shift+PageUp must move a year');

// Unrelated keys pass through untouched.
const pass = keyEvent('a');
tabbables()[0].props.onKeyDown(pass);
assert.equal(pass.prevented, false, 'typing keys must not be captured by the grid');

// Enter selects the focused day; the heading follows.
const focusedKey = tabbables()[0].props['data-rails-day'];
tabbables()[0].props.onKeyDown(keyEvent('Enter'));
settle();
assert.equal(tabbables().length, 1, 'selection must not create a second tab stop');
assert.equal(tabbables()[0].props['data-rails-day'], focusedKey, 'the selected day keeps the grid focus');
assert.notEqual(agendaRel() && flatten(agendaRel()).join(''), 'Today', 'Enter must move the selection off today');

// Space with Shift extends a range from the selected day.
const extend = keyEvent(' ', true);
tabbables()[0].props.onKeyDown(extend);
settle();
assert.ok(find(tree, (node) => node.props?.['data-rails-range-bar'] !== undefined), 'Shift+Space must start a range');
assert.equal(flatten(find(tree, (node) => node.type === 'button' && flatten(node).join('') === 'Single day')).join(''), 'Single day', 'the range must offer a way back');

// --- month picker -----------------------------------------------------------
const trigger = () => find(tree, (node) => node.props?.['data-rails-month-trigger'] !== undefined);
assert.equal(trigger().props['aria-haspopup'], 'dialog', 'the month title must announce its popover');
assert.equal(trigger().props['aria-expanded'], 'false', 'the picker starts closed');
trigger().props.onClick();
settle();
const picker = () => find(tree, (node) => node.props?.['data-rails-month-picker'] !== undefined);
assert.equal(trigger().props['aria-expanded'], 'true', 'the trigger must reflect the open picker');
assert.equal(picker().props.role, 'dialog', 'the picker must be a dialog');
const pickerMonths = () => findAll(picker(), (node) => node.props?.['data-rails-picker-month'] !== undefined);
assert.equal(pickerMonths().length, 12, 'the picker must list twelve months');
const currentMonthButton = pickerMonths().find((node) => node.props['aria-pressed'] === 'true');
assert.equal(flatten(currentMonthButton).join(''), MONTHS[new Date(`${focusedKey}T00:00:00`).getMonth()], 'the visible month is highlighted');

// Year arrows step the picker year without touching the grid.
const pickerYear = () => flatten(find(picker(), (node) => node.props.style?.fontWeight === 600 && node.type === 'span')).join('');
const shownYear = Number(pickerYear());
find(picker(), (node) => node.type === 'button' && node.props['aria-label'] === 'Previous year').props.onClick();
settle();
assert.equal(pickerYear(), String(shownYear - 1), 'the previous-year arrow must step back');
assert.match(grid().props['aria-label'], new RegExp(`${shownYear}`), 'browsing the picker must not navigate the grid yet');

// Choosing a month navigates, clamps the focused day, closes and returns focus.
const target = (new Date(`${focusedKey}T00:00:00`).getMonth() + 1) % 12;
pickerMonths().find((node) => node.props['data-rails-picker-month'] === String(target)).props.onClick();
settle();
assert.equal(picker(), null, 'choosing a month must close the picker');
assert.equal(trigger().props['aria-expanded'], 'false', 'the trigger must reflect the closed picker');
assert.match(grid().props['aria-label'], new RegExp(`${MONTHS[target]} ${shownYear - 1}`), 'the grid must show the chosen month');
const after = new Date(`${tabbables()[0].props['data-rails-day']}T00:00:00`);
assert.equal(after.getMonth(), target, 'focus must land inside the chosen month');
assert.equal(after.getFullYear(), shownYear - 1, 'focus must land inside the chosen year');

// Escape closes without navigating.
trigger().props.onClick();
settle();
assert.ok(picker(), 'the trigger must reopen the picker');
picker().props.onKeyDown(keyEvent('Escape'));
settle();
assert.equal(picker(), null, 'Escape must close the picker');
assert.match(grid().props['aria-label'], new RegExp(`${MONTHS[target]} ${shownYear - 1}`), 'Escape must not navigate');

console.log('✓ WAI-ARIA grid keyboard model, month picker, overflow marker and relative day label passed');
