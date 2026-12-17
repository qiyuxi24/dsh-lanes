import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

// Headless check for the two surfaces added on top of the month grid: the task
// editor (reads /lanes/task, writes /lanes/task and /lanes/task-create) and the
// timeline view (one track per long task, milestones as nodes). The React shim
// re-renders on setState so a click can be followed by another click.
const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (at) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
const today = new Date();
const DAY_A = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2));
const DAY_B = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 9));

const slotEntries = [];
const tabTypes = [];
const dictionaries = new Map();
const posts = [];

let hookStore = new WeakMap();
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

const milestones = [
  { date: DAY_A, title: 'Lab 8 pre-work', done: false },
  { date: DAY_B, title: 'Lab 9 pre-work', done: true },
];

const projection = {
  kind: 'ready',
  root: '/repo',
  counts: { todo: 1, doing: 1 },
  tasks: [
    {
      slug: 'lab',
      description: 'Physics lab report',
      status: 'todo',
      line: 'graded',
      deadline: DAY_B,
      daysLeft: 9,
      milestoneTotal: 2,
      milestoneDone: 1,
      milestones,
      nextMilestone: milestones[1],
    },
    { slug: 'plain', description: 'Plain chore', status: 'doing', line: 'main', deadline: DAY_A, daysLeft: 2, parent: 'course' },
    { slug: 'course', description: 'Course parent', status: 'doing', line: 'main' },
    { slug: 'undated', description: 'No date no node', status: 'todo' },
  ],
  materials: [],
  // A realistic timetable: a valid lecture point on an existing task plus a
  // malformed date that must be skipped rather than crash the whole timeline.
  timetable: {
    termStart: undefined,
    entries: [],
    holidays: [],
    days: [
      { date: 'not-a-date', items: [{ date: 'not-a-date', kind: 'course', title: 'Bad block', slug: 'undated' }] },
      { date: DAY_A, items: [{ date: DAY_A, kind: 'course', title: 'Lecture', slug: 'plain' }] },
    ],
  },
};

const detail = {
  ok: true,
  kind: 'task',
  slug: 'lab',
  root: '/repo',
  meta: {
    slug: 'lab',
    title: 'Physics lab report',
    description: 'Physics lab report',
    status: 'todo',
    line: 'graded',
    deadline: DAY_B,
    judge: 'Teacher',
    goals: ['g-degree'],
    files: ['reports/lab.md'],
    urgency: 40,
  },
  derived: { priority: 'P2', daysLeft: 9, staleDays: 0 },
  sections: {
    goal: 'Hand in all 16 lab reports',
    subtasks: [
      { done: true, text: 'Resubmit lab 7' },
      { done: false, text: 'Write lab 8' },
    ],
    acceptance: '- every report on time',
    progress: '2026-12-01 wrote lab 7',
    blocker: '',
    files: '',
    milestones,
  },
};

const fetch = async (url, init = {}) => {
  if (init.method === 'POST') {
    posts.push({ url, body: JSON.parse(init.body) });
    return {
      ok: true,
      json: async () => ({
        ok: true,
        kind: url === '/lanes/task-create' ? 'created' : 'saved',
        task: { meta: { status: 'todo' }, derived: {}, sections: { milestones } },
      }),
    };
  }
  if (String(url).startsWith('/lanes/task')) return { ok: true, json: async () => detail };
  return { ok: true, json: async () => projection };
};

let moduleDefinition;
runInNewContext(source, {
  window: {
    __ModuleLoader__: { load(definition) { moduleDefinition = definition; } },
    localStorage: { getItem: () => null, setItem() {} },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
  },
  document: { documentElement: { lang: 'en' }, visibilityState: 'visible' },
  fetch,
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
      get: (name) => ({ locale, sessions: { open: async () => {} }, sidebarRightTabs: { register: (d) => (tabTypes.push(d), () => {}) } })[name],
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

async function settle(renderOnce) {
  let treeNext = renderOnce();
  // Components below the panel are only reached when a traversal renders them,
  // so walk the tree to queue their effects, drain, tick, and repeat.
  for (let round = 0; round < 4; round += 1) {
    flatten(treeNext);
    for (const effect of pendingEffects.splice(0)) effect();
    await new Promise((resolveTick) => setTimeout(resolveTick, 0));
    treeNext = renderOnce();
  }
  return treeNext;
}

let tree = render(sidebar.component, { sessionId: 'session-editor' });
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));

// --- timeline (a mode of the calendar, not its own tab) -------------------
find(tree, (node) => node.props?.['data-lanes-calendar-mode'] === 'timeline').props.onClick();
tree = render(sidebar.component, { sessionId: 'session-editor' });

// The agenda is the default reading: a date spine with one row per event and
// the range-only tracks compressed into a band. Most ledgers are a list of
// dated moments, so opening on a gantt mostly drew empty canvas.
assert.ok(find(tree, (node) => node.props?.['data-lanes-timeline-agenda'] !== undefined), 'the timeline must open on the agenda');
const modeChips = findAll(tree, (node) => node.props?.['data-lanes-timeline-mode'] !== undefined);
assert.deepEqual(modeChips.map((node) => node.props['data-lanes-timeline-mode']), ['agenda', 'tracks'], 'the timeline offers the agenda and the board');
assert.equal(modeChips.find((node) => node.props['data-lanes-timeline-mode'] === 'agenda').props['aria-pressed'], 'true', 'the agenda is selected on open');
const agendaRows = findAll(tree, (node) => node.props?.['data-lanes-timeline-point'] !== undefined);
assert.equal(agendaRows.length, 3, 'the agenda folds each task to one row per day');
assert.equal(new Set(agendaRows.map((node) => node.props['data-lanes-timeline-point'])).size, 3, 'a task must not repeat on the same day');
assert.equal(agendaRows.reduce((sum, node) => sum + Number(node.props['data-lanes-timeline-count']), 0), 5, 'every dated node must still be carried');
const labAgenda = agendaRows.find((node) => node.props['data-lanes-timeline-point'] === `lab:${DAY_B}`);
assert.equal(labAgenda.props['data-lanes-timeline-count'], '2', 'a milestone and a deadline on one day share one row');

// A track with no milestone and no deadline is a range, not an event, so it is
// compressed into its own band instead of taking a full row to say "still on".
find(tree, (node) => node.props?.['data-lanes-timeline-mode'] === 'tracks').props.onClick();
tree = render(sidebar.component, { sessionId: 'session-editor' });
const rows = findAll(tree, (node) => node.props?.['data-lanes-timeline-row'] !== undefined);
assert.deepEqual(rows.map((row) => row.props['data-lanes-timeline-row']).sort(), ['course', 'lab', 'plain'], 'the timeline must draw one track per dated task and a group row for a parent with no dated node');
assert.deepEqual(rows.map((row) => row.props['data-lanes-timeline-row']), ['course', 'plain', 'lab'], 'a child track must sit directly under its parent');
assert.equal(rows[0].props['data-lanes-timeline-parent'], '1', 'a parent row states how many children it owns');
assert.equal(rows[1].props['data-lanes-timeline-child'], 'course', 'a child row names its parent');
assert.ok(findAll(tree, (node) => node.props?.['data-lanes-timeline-group'] !== undefined).some((node) => node.props['data-lanes-timeline-group'] === 'course'), 'a parent with no dated node still gets a group rule');
const nodes = findAll(tree, (node) => node.props?.title?.includes('Lab 8 pre-work'));
assert.equal(nodes.length, 1, 'a milestone must render as a node on the track');

// The lane board carries a real time window, a today marker, a legend and one
// lane-coloured bar per task. The old vertical multitrack uppercased the lane
// key before the colour lookup, so every track silently fell back to one tone;
// these assertions pin the per-lane tones now.
const windowChips = findAll(tree, (node) => node.props?.['data-lanes-timeline-window'] !== undefined);
assert.deepEqual(windowChips.map((node) => node.props['data-lanes-timeline-window']), ['2w', '30d', '3m', 'all'], 'the timeline needs 2w / 30d / 3m / all windows');
assert.equal(windowChips.find((node) => node.props['data-lanes-timeline-window'] === 'all').props['aria-pressed'], 'true', 'a short plan must open on the whole range');
assert.ok(find(tree, (node) => node.props?.['data-lanes-timeline-today'] !== undefined), 'the timeline must mark today');
assert.ok(find(tree, (node) => node.props?.['data-lanes-timeline-legend'] !== undefined), 'the timeline must explain its marks');
const bars = findAll(tree, (node) => node.props?.['data-lanes-timeline-bar'] !== undefined);
assert.deepEqual(bars.map((node) => node.props['data-lanes-timeline-bar']).sort(), ['lab', 'plain'], 'one bar per visible track');
const labBar = bars.find((node) => node.props['data-lanes-timeline-bar'] === 'lab');
const plainBar = bars.find((node) => node.props['data-lanes-timeline-bar'] === 'plain');
assert.match(labBar.props.style.background, /state-error-primary/, 'the graded lane must keep its own tone');
assert.match(plainBar.props.style.background, /state-business-primary/, 'the main lane must keep the business tone');
const flags = findAll(tree, (node) => node.props?.['data-lanes-timeline-deadline'] !== undefined);
assert.deepEqual(flags.map((node) => node.props['data-lanes-timeline-deadline']).sort(), ['lab', 'plain'], 'a deadline is a flag, not just another node');

// The window switch narrows the canvas and All restores the plan range.
const rangeText = () => flatten(find(tree, (node) => node.props?.['data-lanes-timeline-range'] !== undefined)).join('');
const rangeAll = rangeText();
find(tree, (node) => node.props?.['data-lanes-timeline-window'] === '2w').props.onClick();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
assert.notEqual(rangeText(), rangeAll, 'switching to 2w must change the window, not only the pressed state');
find(tree, (node) => node.props?.['data-lanes-timeline-window'] === 'all').props.onClick();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
assert.equal(rangeText(), rangeAll, 'returning to All must restore the full plan range');

// Zoom narrows around the visible centre; Fit restores the window.
find(tree, (node) => node.props?.['data-lanes-timeline-zoom'] === 'in').props.onClick();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
assert.notEqual(rangeText(), rangeAll, 'Zoom in must narrow the visible range');
assert.ok(find(tree, (node) => node.props?.['data-lanes-timeline-zoom'] === 'fit' && node.props.disabled === false), 'Fit becomes available while zoomed');
find(tree, (node) => node.props?.['data-lanes-timeline-zoom'] === 'fit').props.onClick();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
assert.equal(rangeText(), rangeAll, 'Fit must restore the window');

// Dragging the ruler selects a sub-range and zooms to it.
let brush = find(tree, (node) => node.props?.['data-lanes-timeline-brush'] !== undefined);
const fakeTarget = { getBoundingClientRect: () => ({ left: 0, width: 320 }), setPointerCapture() {} };
brush.props.onPointerDown({ clientX: 10, button: 0, pointerId: 1, currentTarget: fakeTarget });
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
brush = find(tree, (node) => node.props?.['data-lanes-timeline-brush'] !== undefined);
brush.props.onPointerMove({ clientX: 90, pointerId: 1, currentTarget: fakeTarget });
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
brush = find(tree, (node) => node.props?.['data-lanes-timeline-brush'] !== undefined);
brush.props.onPointerUp({ clientX: 90, pointerId: 1, currentTarget: fakeTarget });
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
assert.notEqual(rangeText(), rangeAll, 'dragging a block on the ruler must zoom to that block');
find(tree, (node) => node.props?.['data-lanes-timeline-zoom'] === 'fit').props.onClick();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));

// Clicking a track expands it (one at a time), and its "open task" action opens
// the board — the timeline is a list of independent task timelines.
const labRow = findAll(tree, (node) => node.props?.['data-lanes-timeline-row'] !== undefined).find((row) => row.props['data-lanes-timeline-row'] === 'lab');
labRow.props.onClick();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
const openTask = find(tree, (node) => node.props?.['data-lanes-timeline-open'] === 'lab');
assert.ok(openTask, 'expanding a track must offer an open-task action');
openTask.props.onClick({ stopPropagation() {} });
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
let board = find(tree, (node) => node.props?.['data-lanes-board'] !== undefined);
assert.ok(board, 'clicking a timeline row must open the task board');
assert.equal(board.props['data-lanes-board'], 'lab');
find(tree, (node) => node.props?.['data-lanes-board-edit'] !== undefined).props.onClick();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
let editor = find(tree, (node) => node.props?.['data-lanes-editor'] !== undefined);
assert.ok(editor, 'the board Edit action must open the task editor');
assert.equal(editor.props['data-lanes-editor'], 'lab');

const milestoneDates = findAll(tree, (node) => node.props?.['data-lanes-milestone-date'] !== undefined);
assert.equal(milestoneDates.length, 2, 'the editor must show one row per milestone');
const subtaskTexts = findAll(tree, (node) => node.props?.['data-lanes-subtask-text'] !== undefined);
assert.equal(subtaskTexts.length, 2, 'the editor must show the subtask checkboxes');
assert.equal(flatten(find(tree, (node) => node.props?.['data-lanes-progress'] !== undefined)).join(''), '2026-12-01 wrote lab 7', 'progress must be shown read-only');
const editParentSelect = find(tree, (node) => node.props?.['data-lanes-field'] === 'parent');
assert.equal(editParentSelect?.type, 'select', 'the existing-task editor must also offer the parent select');
assert.ok(find(editParentSelect, (node) => node.props?.value === 'course'), 'the existing-task parent select must offer course tasks');

// Toggling a milestone and saving posts the whole list to the task route.
find(tree, (node) => node.props?.['data-lanes-milestone-done'] === 0).props.onChange({ target: { checked: true } });
tree = render(sidebar.component, { sessionId: 'session-editor' });
find(tree, (node) => node.props?.['data-lanes-editor-save'] !== undefined).props.onClick();
await new Promise((resolveTick) => setTimeout(resolveTick, 0));
assert.equal(posts.length, 1, 'save must send exactly one request');
assert.equal(posts[0].url, '/lanes/task');
assert.equal(posts[0].body.slug, 'lab');
assert.equal(posts[0].body.milestones.length, 2);
assert.equal(posts[0].body.milestones[0].done, true, 'the toggled milestone must be sent as done');
assert.equal(posts[0].body.meta.judge, 'Teacher');
assert.deepEqual(posts[0].body.meta.goals, ['g-degree']);

// Back, then a new task goes to the create route. The new-task form is four
// fields: it asks for a title (never a slug) and folds the rest behind one
// toggle, so the slug is derived from the title on save.
hookStore = new WeakMap();
tree = await settle(() => render(sidebar.component, { sessionId: 'session-editor' }));
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-tab'] !== undefined).length, 3, 'the back control must restore the view tabs');

find(tree, (node) => node.props?.['data-lanes-task-new'] !== undefined).props.onClick();
tree = render(sidebar.component, { sessionId: 'session-editor' });
editor = find(tree, (node) => node.props?.['data-lanes-editor'] !== undefined);
assert.equal(editor.props['data-lanes-editor'], 'new');
// A brand-new task never asks for a slug and starts with the advanced fields collapsed.
assert.equal(find(tree, (node) => node.props?.['data-lanes-field'] === 'slug'), null, 'new tasks must not ask for a slug');
assert.equal(find(tree, (node) => node.props?.['data-lanes-new-more-fields']), null, 'advanced fields must start collapsed');
// The collapsed form shows exactly the four core fields, nothing else.
const coreNames = new Set(findAll(tree, (node) => node.props?.['data-lanes-field'] !== undefined).map((node) => node.props['data-lanes-field']));
for (const must of ['title', 'line', 'deadline', 'effortHuman']) assert.ok(coreNames.has(must), `a new task must show the ${must} field`);
for (const hidden of ['status', 'description', 'judge', 'repeat', 'priority', 'goals']) assert.ok(!coreNames.has(hidden), `a new task must not show the ${hidden} field before expanding`);
// Opening the disclosure reveals the advanced fields (status, repeat, judge...).
find(tree, (node) => node.props?.['data-lanes-new-more'] !== undefined).props.onClick();
tree = render(sidebar.component, { sessionId: 'session-editor' });
assert.ok(find(tree, (node) => node.props?.['data-lanes-new-more-fields'] !== undefined), 'the toggle must expand the advanced fields');
assert.ok(find(tree, (node) => node.props?.['data-lanes-field'] === 'status') !== null, 'expanded fields must include status');
// The parent is a ledger reference, so the editor offers the live tasks as a
// select (courses first) instead of asking the owner to type a slug by hand.
const parentSelect = find(tree, (node) => node.props?.['data-lanes-field'] === 'parent');
assert.equal(parentSelect?.type, 'select', 'the parent field must be a task select');
assert.ok(find(parentSelect, (node) => node.props?.value === 'course'), 'the parent select must offer course tasks as options');
find(tree, (node) => node.props?.['data-lanes-field'] === 'title').props.onChange({ target: { value: 'Mock exam one' } });
tree = render(sidebar.component, { sessionId: 'session-editor' });
find(tree, (node) => node.props?.['data-lanes-editor-save'] !== undefined).props.onClick();
await new Promise((resolveTick) => setTimeout(resolveTick, 0));
assert.equal(posts.length, 2, 'creating a task must send a second request');
assert.equal(posts[1].url, '/lanes/task-create');
assert.equal(posts[1].body.slug, 'mock-exam-one', 'the slug must be derived from the title');
assert.equal(posts[1].body.meta.title, 'Mock exam one');

console.log('editor: ok');
