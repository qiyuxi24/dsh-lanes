import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

// Headless check for the Eisenhower matrix: explicit urgency/importance floats
// place a task precisely, the 50/50 midlines split the four quadrants, and the
// four quadrants never share a colour.
const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

let moduleDefinition;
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

const dictionaries = new Map();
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
  counts: { todo: 4 },
  tasks: [
    { slug: 'plan', description: 'Plan term', status: 'todo', urgency: 12.5, importance: 88, line: 'graded', updated: '2026-01-01' },
    { slug: 'fire', description: 'Ship hotfix', status: 'doing', urgency: 77.5, importance: 91.5, updated: '2026-01-02' },
    { slug: 'ping', description: 'Answer ping', status: 'todo', urgency: 90, importance: 10, updated: '2026-01-03' },
    { slug: 'idle', description: 'Idle chore', status: 'todo', urgency: 20, importance: 15, line: 'explore', updated: '2026-01-04' },
    { slug: 'done-item', description: 'Already done, awaiting signoff', status: 'review', urgency: 10, importance: 95, updated: '2026-01-05' },
    // A recurring course and a shift: the projection marks them recurring, so
    // they stay out of the matrix even though they carry scores.
    { slug: 'course-01', description: 'High math', status: 'doing', urgency: 70, importance: 80, kind: 'course', matrixHidden: true, updated: '2026-01-06' },
    { slug: 'shift-a', description: 'Weekend shift', status: 'todo', urgency: 60, importance: 70, kind: 'block', matrixHidden: true, updated: '2026-01-07' },
    // A one-off dated exam carries a real deadline, so it stays in the matrix.
    { slug: 'exam-dated', description: 'Final exam', status: 'todo', urgency: 85, importance: 90, recurring: false, matrixHidden: false, updated: '2026-01-08' },
  ],
  materials: [],
};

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
  fetch: async () => ({ ok: true, json: async () => payload }),
  setInterval: () => 1,
  clearInterval() {},
  AbortController,
  URLSearchParams,
});

assert.ok(moduleDefinition, 'client module did not register');
const plugin = moduleDefinition.factory((name) => (name === 'react' ? React : undefined));
const slotEntries = [];
plugin.apply({
  inject(_names, callback) {
    return callback({
      get: (name) => ({ locale, sessions: { open: async () => {} }, sidebarRightTabs: { register: () => () => {} } })[name],
      effect: (effect) => effect(),
    });
  },
  slots: {
    inject(_name, callback) { return callback(); },
    register(options, component) { slotEntries.push({ options, component }); return () => {}; },
  },
});

const sidebar = slotEntries.find((entry) => entry.options.name === 'sidebar.right.pane.tab');
assert.ok(sidebar, 'sidebar panel registration is missing');

function findAll(node, predicate, out = []) {
  if (Array.isArray(node)) { node.forEach((child) => findAll(child, predicate, out)); return out; }
  if (!node || typeof node !== 'object') return out;
  if (predicate(node)) out.push(node);
  if (typeof node.type === 'function') return findAll(render(node.type, node.props), predicate, out);
  return findAll(node.children, predicate, out);
}
function find(node, predicate) {
  if (Array.isArray(node)) { for (const child of node) { const hit = find(child, predicate); if (hit) return hit; } return null; }
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  if (typeof node.type === 'function') return find(render(node.type, node.props), predicate);
  return find(node.children, predicate);
}
const settle = () => { for (const effect of pendingEffects.splice(0)) effect(); };

let tree = render(sidebar.component, { sessionId: 'matrix' });
settle();
await new Promise((resolveTick) => setTimeout(resolveTick, 0));
tree = render(sidebar.component, { sessionId: 'matrix' });
settle();

find(tree, (node) => node.props?.['data-lanes-tab'] === 'matrix').props.onClick();
settle();
dirty = false;
tree = render(sidebar.component, { sessionId: 'matrix' });
settle();

const dots = findAll(tree, (node) => node.props?.['data-lanes-matrix-dot'] !== undefined);
assert.equal(dots.length, 5, `only outstanding work is plotted; finished (review) and recurring tasks are not, got ${dots.length}`);
const bySlug = new Map(dots.map((dot) => [dot.props['data-lanes-matrix-dot'], dot]));
assert.ok(!bySlug.has('done-item'), 'a finished task must not keep a dot in the quadrant');
assert.ok(!bySlug.has('course-01'), 'a recurring course must not clutter the matrix');
assert.ok(!bySlug.has('shift-a'), 'a recurring shift block must not clutter the matrix');
assert.ok(bySlug.has('exam-dated'), 'a one-off dated exam belongs in the matrix');

// 50/50 split: plan(12.5,88)=Q2, fire(77.5,91.5)=Q1, ping(90,10)=Q3, idle(20,15)=Q4, exam(85,90)=Q1.
assert.deepEqual(
  Object.fromEntries(dots.map((dot) => [dot.props['data-lanes-matrix-dot'], dot.props['data-lanes-quadrant']])),
  { plan: 'q2', fire: 'q1', ping: 'q3', idle: 'q4', 'exam-dated': 'q1' },
  'the 50/50 midlines put a task in the wrong quadrant',
);

// Floats survive: plan sits at x≈12.5, and a ±3 jitter is the only allowance.
const leftOf = (dot) => Number.parseFloat(dot.props.style.left);
const bottomOf = (dot) => Number.parseFloat(dot.props.style.bottom);
assert.ok(Math.abs(leftOf(bySlug.get('plan')) - 12.5) <= 3.01, `x should track the urgency score, got ${leftOf(bySlug.get('plan'))}`);
assert.ok(Math.abs(bottomOf(bySlug.get('plan')) - 88) <= 3.01, `y should track the importance score, got ${bottomOf(bySlug.get('plan'))}`);
assert.ok(Math.abs(bottomOf(bySlug.get('fire')) - 91.5) <= 3.01, 'a half-point importance must not be rounded away');

// Four quadrants, four distinct colours.
const backgrounds = new Set(dots.map((dot) => dot.props.style.background));
assert.equal(backgrounds.size, 4, 'the four quadrants must not share a colour');
assert.equal(bySlug.get('fire').props.style.background, 'var(--dsw-alias-state-error-primary)', 'Q1 is the do-first red');
assert.equal(bySlug.get('plan').props.style.background, 'var(--dsw-alias-state-business-primary)', 'Q2 is the schedule blue');

// Every dot is a detail entry point.
const detail = find(tree, (node) => node.props?.['data-lanes-matrix-detail'] !== undefined);
assert.equal(detail, null, 'no detail card should open before a dot is clicked');
bySlug.get('ping').props.onClick();
settle();
dirty = false;
tree = render(sidebar.component, { sessionId: 'matrix' });
settle();
const opened = find(tree, (node) => node.props?.['data-lanes-matrix-detail'] !== undefined);
assert.equal(opened.props['data-lanes-matrix-detail'], 'ping', 'the clicked dot did not open its detail');

console.log('✓ Eisenhower matrix: float placement, quadrant split, distinct colours and dot details passed');
