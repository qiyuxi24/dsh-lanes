#!/usr/bin/env node
// The panel's four shared drawing primitives — `Segmented`, `Chip`,
// `ViewHeader`, `TaskActions` — and the state machine behind the last one.
//
// Why this file exists: the panel used to draw the same idea five times. Five
// "small mutually-exclusive choice" rails (view tabs, calendar month/week, the
// settings tabs, the timeline window/mode/zoom groups) each had its own radius,
// padding, weight and border; four full-page headers each had its own title
// size (14 / 15 / 16 / 18px) and back button. Nothing compared them, so they
// drifted, and the panel read as a pile of windows rather than one surface.
//
// The fix is one implementation per idea, and this test is the guard: it renders
// the primitives through the real panel, so a claim like "every state offers a
// legal next move" is checked by running it rather than by grepping the source.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, '../client.js'), 'utf8');

const payload = {
  kind: 'ready',
  root: '/repo',
  counts: { doing: 1, todo: 1, review: 1 },
  tasks: [
    { slug: 'in-progress', description: 'Being worked on', status: 'doing', line: 'main', daysLeft: 3 },
    { slug: 'waiting', description: 'Not started', status: 'todo', line: 'graded', daysLeft: 5 },
    { slug: 'to-accept', description: 'Awaiting sign-off', status: 'review', line: 'creative', reviewRequest: 'look at the diff' },
  ],
  materials: [],
  timetable: null,
};

// --- a minimal React that can re-render ----------------------------------
// The panel is stateful (which view, which calendar mode), and a task row's
// moves depend on the status the panel received, so the shim has to survive a
// second render rather than being rebuilt from scratch.
const hookSlots = new Map();
let currentType = null;
let cursor = 0;
let dirty = false;
const pendingEffects = [];

function sameDeps(prev, next) {
  if (!Array.isArray(prev) || !Array.isArray(next)) return false;
  if (prev.length !== next.length) return false;
  return prev.every((value, index) => Object.is(value, next[index]));
}

// A memo slot keeps its value while the dependency list is unchanged, which is
// the whole point of `useMemo` / `useCallback`: a fresh identity per render
// invalidates every effect that lists it.
function memoSlot(kind, deps, make) {
  const store = hookSlots.get(currentType) ?? [];
  const index = cursor++;
  const previous = store[index];
  if (previous && previous.kind === kind && sameDeps(previous.deps, deps)) return previous.value;
  const value = make();
  store[index] = { kind, deps: Array.isArray(deps) ? [...deps] : deps, value };
  hookSlots.set(currentType, store);
  return value;
}

function renderType(type, props) {
  const savedType = currentType;
  const savedCursor = cursor;
  currentType = type;
  cursor = 0;
  try {
    return type(props);
  } finally {
    currentType = savedType;
    cursor = savedCursor;
  }
}

const React = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children };
  },
  useState(initial) {
    const store = hookSlots.get(currentType) ?? [];
    const index = cursor++;
    if (!(index in store)) {
      store[index] = { value: typeof initial === 'function' ? initial() : initial };
      hookSlots.set(currentType, store);
    } else if (store[index].next !== undefined) {
      store[index].value = store[index].next;
      delete store[index].next;
    }
    const slot = store[index];
    const setter = (next) => {
      slot.next = typeof next === 'function' ? next(slot.value) : next;
      dirty = true;
    };
    return [slot.value, setter];
  },
  // An effect is queued only when its deps changed (or it has none, which in
  // React means "every render"). Without this the board's load effect re-fires
  // on the render its own result caused, so it can never reach the loaded state.
  useEffect(effect, deps) {
    const store = hookSlots.get(currentType) ?? [];
    const index = cursor++;
    const previous = store[index];
    const changed = !previous || !Array.isArray(deps) || !sameDeps(previous.deps, deps);
    store[index] = { kind: 'effect', deps: Array.isArray(deps) ? [...deps] : deps, value: previous?.value };
    hookSlots.set(currentType, store);
    if (changed) pendingEffects.push(effect);
    return undefined;
  },
  // `useCallback` / `useMemo` are identity-stable in React while their deps do
  // not change. Returning the argument on every call instead — which an earlier
  // version of this shim did — makes every effect that depends on a callback
  // re-fire on every render: the task board's `useEffect([load])` re-ran each
  // time, flipped itself back to `loading`, and the board never drew. The deps
  // comparison is the part of the contract the panel actually relies on.
  useMemo(fn, deps) {
    return memoSlot('memo', deps, fn);
  },
  useCallback(fn, deps) {
    return memoSlot('callback', deps, () => fn);
  },
  useRef(initial) {
    const store = hookSlots.get(currentType) ?? [];
    const index = cursor++;
    if (!(index in store)) store[index] = { value: { current: initial } };
    return store[index].value;
  },
};

const dictionaries = new Map();
const locale = {
  register(namespace, id, dictionary) {
    dictionaries.set(`${namespace}:${id}`, dictionary);
    return () => dictionaries.delete(`${namespace}:${id}`);
  },
  bind: (namespace) => (key) => dictionaries.get(`${namespace}:en`)?.[key] ?? key,
  getSnapshot: () => ({ active: 'en', revision: 0 }),
  subscribe: () => () => {},
};

let moduleDefinition;
// `fetch` answers by route: the projection feeds the panel, and the task route
// feeds the board, which must load one task before it can draw its header.
const taskPayload = {
  ok: true,
  slug: 'waiting',
  meta: { title: 'Not started', description: 'Not started', status: 'todo', line: 'graded' },
  sections: { milestones: [], resources: [] },
  derived: { daysLeft: 5 },
};
// Every request the panel makes, so a closure can be shown to travel through the
// form rather than around it.
const requests = [];
runInNewContext(source, {
  window: {
    __ModuleLoader__: { load: (definition) => { moduleDefinition = definition; } },
    localStorage: { getItem: () => null, setItem() {} },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
  },
  document: { documentElement: { lang: 'en' }, visibilityState: 'visible' },
  fetch: async (url, init) => {
    requests.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body ?? null });
    const slug = /slug=([^&]+)/.exec(String(url))?.[1];
    return {
      ok: true,
      json: async () => (String(url).startsWith('/lanes/task?')
        ? { ...taskPayload, slug: decodeURIComponent(slug ?? 'waiting'), meta: { ...taskPayload.meta, status: slug === 'to-accept' ? 'review' : 'todo' } }
        : payload),
    };
  },
  setInterval: () => 1,
  clearInterval() {},
  AbortController,
  URLSearchParams,
});

assert.ok(moduleDefinition, 'client module did not register');
const factory = moduleDefinition.factory;
if (typeof factory !== 'function') throw new Error('the client module did not expose a factory');

const plugin = factory((name) => (name === 'react' ? React : undefined));

const slotEntries = [];
plugin.apply({
  inject: (_names, callback) => callback({
    get: (name) => ({ locale, sessions: {}, uiWorkspace: {}, sidebarRightTabs: { register: () => () => {} } })[name],
    effect: (effect) => effect(),
  }),
  slots: {
    inject: (_name, callback) => callback(),
    register(options, component) {
      slotEntries.push({ options, component });
      return () => {};
    },
  },
});

const sidebar = slotEntries.find((entry) => entry.options.name === 'sidebar.right.pane.tab');
assert.ok(sidebar, 'sidebar panel registration is missing');

// Rendering the root is not enough: a view is returned as an *element*, so its
// own hooks only run when something walks into it. The task board loads its
// task from an effect, and an effect that never runs leaves the board on its
// loading branch forever.
//
// The walk also has to be bounded, and this is the part that bit: `Panel`
// returns early for the board and the editor, so those renders call fewer hooks
// than a list render does. Re-rendering it more times than the real `setState`
// cycle does shifts the hook slots and the open task is forgotten. Two passes —
// one to fire the load, one to render its answer — is what the real panel does,
// so that is what the shim does.
function* walk(node) {
  if (Array.isArray(node)) {
    for (const child of node) yield* walk(child);
    return;
  }
  if (!node || typeof node !== 'object') return;
  yield node;
  if (typeof node.type === 'function') {
    yield* walk(renderType(node.type, node.props));
    return;
  }
  yield* walk(node.children);
}

const settle = async (component, passes = 2) => {
  for (let pass = 0; pass < passes; pass += 1) {
    const tree = renderType(component, { sessionId: 'session-primitives' });
    for (const _ of walk(tree)) { /* renders every function component */ }
    for (const effect of pendingEffects.splice(0)) effect();
    await new Promise((tick) => setTimeout(tick, 0));
  }
  const tree = renderType(component, { sessionId: 'session-primitives' });
  for (const _ of walk(tree)) { /* the final walk renders the leaves */ }
  for (const effect of pendingEffects.splice(0)) effect();
  return tree;
};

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
  if (typeof node.type === 'function') return find(renderType(node.type, node.props), predicate);
  return find(node.children, predicate);
}

function findAll(node, predicate, out = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => findAll(child, predicate, out));
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  if (predicate(node)) out.push(node);
  if (typeof node.type === 'function') return findAll(renderType(node.type, node.props), predicate, out);
  return findAll(node.children, predicate, out);
}

function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  if (node === null || node === undefined) return '';
  if (typeof node !== 'object') return String(node);
  return text(node.children);
}

// --- 1. Segmented is the only rail ---------------------------------------
let tree = await settle(sidebar.component);
assert.ok(find(tree, (node) => node.props?.['data-lanes-tab'] !== undefined), 'the ledger never reached the panel');

const tabs = findAll(tree, (node) => node.props?.['data-lanes-tab'] !== undefined);
assert.deepEqual(tabs.map((node) => node.props['data-lanes-tab']), ['calendar', 'board', 'matrix'], 'the view tabs changed');
// One raised cell and two flat ones, all from the same three style objects: the
// state is expressed as the layer swap, which is what makes them read as one
// family instead of three separate buttons.
const [calendarTab, boardTab, matrixTab] = tabs;
assert.match(JSON.stringify(calendarTab.props.style), /--dsw-alias-bg-layer-1/, 'the selected segment must be raised');
assert.doesNotMatch(JSON.stringify(boardTab.props.style), /--dsw-alias-bg-layer-1/, 'an idle segment must stay flat');
assert.doesNotMatch(JSON.stringify(matrixTab.props.style), /--dsw-alias-bg-layer-1/, 'an idle segment must stay flat');
// Both states come from `styles.segBtn` / `styles.segBtnActive`, so the padding
// and radius agree; only the surface differs.
assert.match(JSON.stringify(calendarTab.props.style), /borderRadius":"999px/, 'every segment shares the rail radius');
assert.match(JSON.stringify(boardTab.props.style), /borderRadius":"999px/, 'every segment shares the rail radius');
assert.equal(calendarTab.props['aria-pressed'], 'true', 'the calendar view must start pressed');

// The rail itself carries the segmented surface, and there is exactly one of it
// for the three view tabs. It is identified by the shared rail style rather than
// by DOM nesting, because the tree here is component-level, not element-level.
const rails = findAll(tree, (node) => {
  const style = JSON.stringify(node.props?.style ?? {});
  return style.includes('--dsw-alias-bg-layer-2') && style.includes('borderRadius":"999px') && node.props?.role === 'group';
});
assert.equal(rails.length, 2, 'one rail for the view tabs and one for the calendar mode are expected on the calendar view');

// The calendar's month/week/timeline switch is the same primitive.
const modes = findAll(tree, (node) => node.props?.['data-lanes-calendar-mode'] !== undefined);
assert.deepEqual(modes.map((node) => node.props['data-lanes-calendar-mode']), ['month', 'week', 'timeline'], 'the calendar needs month/week/timeline');
assert.equal(modes[0].props['aria-pressed'], 'true', 'month must start selected');

find(tree, (node) => node.props?.['data-lanes-calendar-mode'] === 'week').props.onClick();
tree = await settle(sidebar.component);
assert.deepEqual(
  findAll(tree, (node) => node.props?.['data-lanes-calendar-mode'] !== undefined)
    .filter((node) => node.props['aria-pressed'] === 'true')
    .map((node) => node.props['data-lanes-calendar-mode']),
  ['week'],
  'exactly one segment may be pressed after a switch',
);

find(tree, (node) => node.props?.['data-lanes-calendar-mode'] === 'month').props.onClick();
tree = await settle(sidebar.component);
find(tree, (node) => node.props?.['data-lanes-tab'] === 'board').props.onClick();
tree = await settle(sidebar.component);

// --- 2. Chip is the only filter pill ------------------------------------
const chips = findAll(tree, (node) => node.props?.['data-lanes-filter'] !== undefined);
assert.deepEqual(chips.map((node) => node.props['data-lanes-filter']), ['all', 'doing', 'todo', 'review', 'blocked'], 'the status filter must cover every state plus all');
assert.equal(chips[0].props['aria-pressed'], 'true', 'the "all" chip must start pressed');
assert.equal(text(chips[1]).replace(/\d+$/, ''), 'In progress', 'the chip label must be the status name');
assert.match(text(chips[0]), /All\s*3$/, 'the "all" chip must carry the total');
assert.match(text(chips[1]), /In progress\s*1$/, 'each status chip must carry its own count');
assert.doesNotMatch(JSON.stringify(chips[1].props.style), /--dsw-alias-bg-layer-2/, 'a chip must not paint the segmented rail surface');

// The same control row, in the same order, on all three views. This is the
// assertion that would have caught the actual complaint: the calendar used to
// open on a Month/Week/Timeline row with no search at all, while the board and
// matrix opened on search + chips, so the controls moved and changed shape
// whenever the view changed.
// The shape of the row, not every member of it: "search, then the chips, then
// the view's own switch" is what has to hold. Which chip is pressed and which
// mode is selected are checked separately above.
const controlOrder = (current) => {
  const row = find(current, (node) => node.props?.['data-lanes-filter-row'] !== undefined);
  assert.ok(row, 'every view with a task list needs the shared control row');
  const flat = findAll(row, (node) =>
    node.props?.['data-lanes-search'] !== undefined
    || node.props?.['data-lanes-filter'] !== undefined
    || node.props?.['data-lanes-calendar-mode'] !== undefined)
    .map((node) => (node.props['data-lanes-search'] !== undefined
      ? 'search'
      : node.props['data-lanes-filter'] !== undefined
        ? `chip:${node.props['data-lanes-filter']}`
        : 'mode'));
  // Collapse the run of chips and the run of modes to one entry each.
  return flat.filter((id, index) => {
    const family = id.startsWith('chip:') ? 'chip' : id;
    const previous = index === 0 ? null : flat[index - 1];
    const previousFamily = previous === null ? null : (previous.startsWith('chip:') ? 'chip' : previous);
    return family !== previousFamily;
  }).map((id) => (id.startsWith('chip:') ? 'chip' : id));
};

find(tree, (node) => node.props?.['data-lanes-tab'] === 'calendar').props.onClick();
tree = await settle(sidebar.component);
assert.deepEqual(controlOrder(tree), ['search', 'chip', 'mode'], 'the calendar must lead with search and chips, with its own switch trailing');

find(tree, (node) => node.props?.['data-lanes-tab'] === 'board').props.onClick();
tree = await settle(sidebar.component);
assert.deepEqual(controlOrder(tree), ['search', 'chip'], 'the board has no exclusive switch, so its row is only search and chips');

find(tree, (node) => node.props?.['data-lanes-tab'] === 'matrix').props.onClick();
tree = await settle(sidebar.component);
assert.deepEqual(controlOrder(tree), ['search', 'chip'], 'the matrix must match the board exactly');

// Back to the board: the rows and their moves are what the rest of the file
// checks, and the matrix draws dots rather than rows.
find(tree, (node) => node.props?.['data-lanes-tab'] === 'board').props.onClick();
tree = await settle(sidebar.component);

// --- 3. Every task row offers the legal next moves -----------------------
const rows = findAll(tree, (node) => node.props?.['data-lanes-task-row'] !== undefined);
assert.equal(rows.length, 3, `expected one row per task, got ${rows.length}`);

const movesFor = (slug) =>
  findAll(tree, (node) => typeof node.props?.['data-lanes-move'] === 'string' && node.props['data-lanes-move'].startsWith(`${slug}:`))
    .map((node) => node.props['data-lanes-move'].slice(slug.length + 1));

assert.deepEqual(movesFor('in-progress'), ['pause', 'finish'], 'a doing task must offer pause and finish');
assert.deepEqual(movesFor('waiting'), ['start', 'finish'], 'a to-do task must offer start and finish');
assert.deepEqual(movesFor('to-accept'), ['accept', 'reopen'], 'a review task must offer accept and reopen');

// Acting on a row must not also open the task, so every move stops the click.
for (const button of findAll(tree, (node) => typeof node.props?.['data-lanes-move'] === 'string')) {
  let stopped = false;
  button.props.onClick({ stopPropagation: () => { stopped = true; } });
  assert.ok(stopped, `the ${button.props['data-lanes-move']} move must stop propagation so the row does not also open the task`);
}

// --- 4. One task card, wherever a task is drawn --------------------------
// The panel used to draw a task three different ways: the board's bordered row,
// the agenda's borderless row with a lane stripe and no actions, and the focus
// strip's title-only line — three radii (12 / 10 / 8) and three border weights,
// so the same task looked like three different objects depending on the tab.
// `TaskCard` is now the only place a task is drawn. The guard has two halves:
// every row on screen is that card, and no component keeps a task-shaped
// surface of its own to drift back to.
const cards = findAll(tree, (node) => node.props?.['data-lanes-card'] !== undefined);
assert.equal(cards.length, 3, `every task row must be one card, got ${cards.length} cards for 3 tasks`);
for (const card of cards) {
  assert.equal(card.props.role, 'button', 'a card must stay keyboard-activatable');
  assert.equal(card.props.tabIndex, 0, 'a card must stay in the tab order');
  assert.ok(card.props.style?.borderRadius, 'a card must carry the shared surface, not a stripped row');
}
for (const retired of ['recentRow', 'recentHead', 'recentMeta', 'focusRow', 'matrixDetailHead', 'matrixDetailRow']) {
  assert.equal(new RegExp(`^\\s+${retired}:`, 'm').test(source), false, `styles.${retired} is retired; a task is drawn by TaskCard`);
}
assert.equal(
  (source.match(/style: \{ \.\.\.styles\.item, \.\.\.styles\.itemCompact \}/g) ?? []).length,
  2,
  'only the material and course reference rows may compose the card by hand; a task goes through TaskCard',
);

// --- 5. ViewHeader is the only full-page header -------------------------
// A review row's accept must route to the closure path, never to the generic
// state mover: MOVES.accept carries `state: null`, so a mover would re-save the
// current state and silently do nothing.
assert.match(source, /if \(id === 'accept' && typeof onAccept === 'function'\) onAccept\(slug\);/, 'accept must not be routed through the state mover');
assert.match(source, /accept: \{ label: 'accept', state: null, verdict: 'accept' \}/, 'accept must have no target state');

for (const hook of ['data-lanes-board-back', 'data-lanes-editor-back', 'data-lanes-archive-back', 'data-lanes-settings-back', 'data-lanes-day-back']) {
  assert.match(source, new RegExp(`backAttr: '${hook}'`), `the ${hook} control must come from the shared view header`);
}
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-view-back'] !== undefined).length, 0, 'the board list is not a full-page view, so it must not draw a back control');

// Opening a task produces exactly one header frame, not a second one around it.
// `settle` is already two passes (fire the load, render the answer), so this is
// a single settle — a second one would re-render past the point where the real
// `setState` cycle stops, and `Panel`'s early returns make extra renders shift
// the hook slots rather than being harmlessly idempotent.
find(tree, (node) => node.props?.['data-lanes-task-row'] === 'waiting').props.onClick();
tree = await settle(sidebar.component);
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-board-back'] !== undefined).length, 1, 'the task board must draw exactly one back control through ViewHeader');
assert.ok(find(tree, (node) => node.props?.['data-lanes-board'] !== undefined), 'clicking a row must still open the board');

// The board offers the same move set as the row, from the same component.
assert.deepEqual(
  findAll(tree, (node) => typeof node.props?.['data-lanes-move'] === 'string').map((node) => node.props['data-lanes-move']),
  ['waiting:start', 'waiting:finish'],
  'the board must offer exactly the to-do moves for a to-do task',
);

// --- 6. Accepting is a signature, not a click ---------------------------
// The plugin's whole claim is that the agent cannot close its own work and the
// owner's acceptance is real. It used to be a single click that the route filled
// in with a timestamp it wrote for itself — a signature nobody signed. The board
// now asks for the two lines the archive record is made of, and the request is
// refused here before it is even sent.
find(tree, (node) => node.props?.['data-lanes-board-back'] !== undefined).props.onClick();
tree = await settle(sidebar.component);
find(tree, (node) => node.props?.['data-lanes-task-row'] === 'to-accept').props.onClick();
tree = await settle(sidebar.component);

// The review row's accept opens the task rather than archiving it: nothing is
// sent to the complete route while the owner has not typed anything.
const before = requests.length;
const noop = { stopPropagation() {} };
find(tree, (node) => node.props?.['data-lanes-move'] === 'to-accept:accept').props.onClick(noop);
tree = await settle(sidebar.component);
assert.equal(
  requests.slice(before).filter((request) => request.url.startsWith('/lanes/complete')).length,
  0,
  'the accept action must not archive the task by itself',
);

// The board's own accept opens the form, and the form is not the closure.
const boardAccept = findAll(tree, (node) => node.props?.['data-lanes-move'] === 'to-accept:accept');
assert.equal(boardAccept.length, 1, 'the review board must still offer its accept action');
boardAccept[0].props.onClick(noop);
tree = await settle(sidebar.component);
assert.ok(find(tree, (node) => node.props?.['data-lanes-accept-form'] !== undefined), 'accepting must open the sign-off form');
assert.ok(find(tree, (node) => node.props?.['data-lanes-accept-evidence'] !== undefined), 'the form must ask what was checked');
assert.ok(find(tree, (node) => node.props?.['data-lanes-accept-signoff'] !== undefined), 'the form must ask for the owner\'s words');

// Confirming with nothing typed is refused in place, and still nothing is sent.
const submitted = requests.length;
find(tree, (node) => node.props?.['data-lanes-accept-yes'] !== undefined).props.onClick();
tree = await settle(sidebar.component);
assert.equal(
  requests.slice(submitted).filter((request) => request.url.startsWith('/lanes/complete')).length,
  0,
  'an empty sign-off must not reach the route',
);
assert.match(text(find(tree, (node) => node.props?.['data-lanes-board-error'] !== undefined)), /evidence/i, 'an empty sign-off must say why it was refused');

// Typing both lines and confirming sends one POST carrying exactly what was
// typed — the panel never invents the words.
find(tree, (node) => node.props?.['data-lanes-accept-evidence'] !== undefined).props.onChange({ target: { value: 'ran the suite, 63/63' } });
tree = await settle(sidebar.component);
find(tree, (node) => node.props?.['data-lanes-accept-signoff'] !== undefined).props.onChange({ target: { value: 'ok, ship it' } });
tree = await settle(sidebar.component);
const confirmed = requests.length;
find(tree, (node) => node.props?.['data-lanes-accept-yes'] !== undefined).props.onClick();
await settle(sidebar.component);
const closures = requests.slice(confirmed).filter((request) => request.url.startsWith('/lanes/complete'));
assert.equal(closures.length, 1, 'a signed accept must send exactly one request');
assert.equal(closures[0].method, 'POST', 'the closure travels in the body, not in the query string');
assert.deepEqual(
  JSON.parse(closures[0].body),
  { slug: 'to-accept', evidence: 'ran the suite, 63/63', signoff: 'ok, ship it', sessionId: 'session-primitives' },
  'the request must carry the typed evidence and sign-off verbatim',
);

console.log('panel-primitives: ok (segmented, chip, view header, the task move set and one card)');
