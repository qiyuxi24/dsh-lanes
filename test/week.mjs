import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

// Headless check for the timetable-style week view: seven day columns, an hour
// axis with the week's own span, blocks positioned by real minutes, all-day
// material in a strip of its own, and week-number filtering applied the way
// lib/schedule.js applies it.
const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (at) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
const today = new Date();
const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
const day = (offset) => keyOf(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset));
const MON = day(0);
const TUE = day(1);
const WED = day(2);
const THU = day(3);

const slotEntries = [];
const dictionaries = new Map();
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
  counts: { todo: 1 },
  tasks: [
    { slug: 'lab-report', description: 'Lab report', status: 'todo', line: 'graded', deadline: THU, daysLeft: 1, updated: THU },
  ],
  materials: [],
  timetable: {
    // The Monday of this week is week 1, so an odd-only class must vanish when
    // the view moves to next week.
    termStart: MON,
    entries: [
      {
        kind: 'course',
        title: '高等数学',
        when: { kind: 'weekly', days: [0], start: '08:10', end: '09:50' },
        place: '教西A101',
        weeks: { parity: 'all', weeks: [1, 2] },
      },
      {
        kind: 'course',
        title: '单周实验',
        when: { kind: 'weekly', days: [0], start: '10:00', end: '11:40' },
        place: '实验楼302',
        weeks: { parity: 'odd', weeks: [1] },
      },
      {
        kind: 'course',
        title: '高等数学',
        when: { kind: 'weekly', days: [3], start: '08:10', end: '09:50' },
        place: '教西A101',
        weeks: { parity: 'all', weeks: [1, 2] },
      },
      {
        kind: 'exam',
        title: 'CSP 认证',
        when: { kind: 'date', date: TUE, start: '15:00', end: '19:00' },
        place: '机考',
      },
      {
        kind: 'event',
        title: '班会',
        when: { kind: 'date', date: WED },
      },
    ],
    days: [],
  },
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
      get: (name) => ({ locale, sessions: { open: async () => {} }, sidebarRightTabs: { register: () => () => {} } })[name],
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

const settle = () => {
  for (const effect of pendingEffects.splice(0)) effect();
};

let tree = render(sidebar.component, { sessionId: 'session-week' });
settle();
await new Promise((resolveTick) => setTimeout(resolveTick, 0));
tree = render(sidebar.component, { sessionId: 'session-week' });
settle();

find(tree, (node) => node.props?.['data-lanes-tab'] === 'calendar').props.onClick();
settle();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-week' });
settle();
find(tree, (node) => node.props?.['data-lanes-calendar-mode'] === 'week').props.onClick();
settle();
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-week' });
settle();

// --- the grid -------------------------------------------------------------
assert.ok(find(tree, (node) => node.props?.['data-lanes-week'] !== undefined), 'the week mode did not render the timetable grid');
const columns = findAll(tree, (node) => node.props?.['data-lanes-week-col'] !== undefined);
assert.equal(columns.length, 7, `the timetable needs seven day columns, got ${columns.length}`);
assert.deepEqual(columns.map((column) => column.props['data-lanes-week-col']), [MON, TUE, WED, THU, day(4), day(5), day(6)]);

const heads = findAll(tree, (node) => node.props?.['data-lanes-week-day'] !== undefined);
assert.equal(heads.length, 7, 'every day needs its own column header');
assert.equal(flatten(heads[0]).join(' ').trim(), `Mo ${Number(MON.slice(5, 7))}/ ${Number(MON.slice(8, 10))}`, 'the first header must name its weekday, month and date');

const canvas = find(tree, (node) => node.props?.['data-lanes-week-canvas'] !== undefined);
assert.ok(canvas, 'the hour canvas is missing');
assert.equal(canvas.props['data-lanes-week-canvas'], '8-19', `the axis must span 08:00-19:00 for this week, got ${canvas.props['data-lanes-week-canvas']}`);
assert.equal(canvas.props.style.height, `${(19 - 8) * 46}px`, 'the canvas height must follow the hour span');

const hourLabels = findAll(tree, (node) => node.props?.['data-lanes-week-hour'] !== undefined);
assert.equal(hourLabels.length, 12, `expected an hour label per hour from 08:00 to 19:00, got ${hourLabels.length}`);
assert.equal(hourLabels[0].props['data-lanes-week-hour'], '08:00');
assert.equal(hourLabels[hourLabels.length - 1].props['data-lanes-week-hour'], '19:00');

// --- blocks carry real minutes -------------------------------------------
const blocks = findAll(tree, (node) => node.props?.['data-lanes-week-block'] !== undefined);
const byTitle = new Map(blocks.map((block) => [block.props['data-lanes-week-block'], block]));
// 高等数学 runs on both Monday and Thursday; geometry is checked on Monday.
const maths = blocks.find((block) => block.props['data-lanes-week-block'] === '高等数学' && block.props['data-lanes-week-block-day'] === MON);
assert.ok(maths, 'the Monday course block is missing');
assert.equal(maths.props['data-lanes-week-start'], '08:10');
assert.equal(maths.props['data-lanes-week-end'], '09:50');
assert.equal(maths.props['data-lanes-week-duration'], '100', 'a 08:10-09:50 class is 100 minutes long');
const topPx = Number.parseFloat(maths.props.style.top);
const heightPx = Number.parseFloat(maths.props.style.height);
assert.ok(Math.abs(topPx - 10 * (46 / 60)) < 1.5, `a class starting at :10 must sit 10 minutes below the 08:00 line, got ${topPx}px`);
assert.ok(Math.abs(heightPx - 100 * (46 / 60)) < 1.5, `a 100-minute class must be 100 minutes tall, got ${heightPx}px`);
assert.match(maths.props.style.borderLeftColor, /var\(--dsw-alias-state-/, 'courses need a host theme accent');
assert.match(maths.props.style.background, /color-mix\(in srgb, var\(--dsw-alias-state-/, 'the course card background is tinted from its accent');

const exam = byTitle.get('CSP 认证');
assert.ok(exam, 'the one-off exam is missing');
assert.equal(exam.props['data-lanes-week-block-day'], TUE);
assert.equal(exam.props['data-lanes-week-duration'], '240', 'a 15:00-19:00 exam is 240 minutes long');
assert.match(exam.props.style.borderLeftColor, /--dsw-alias-state-error-primary/, 'exams need their own accent');

// --- all-day material and due tasks --------------------------------------
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-week-allday-item'] !== undefined).length, 1, 'the dateless entry must land in the all-day strip');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-week-due'] !== undefined)[0]?.props['data-lanes-week-due'], 'lab-report', 'the due task must sit in the all-day strip');

// --- week-number filtering and navigation --------------------------------
assert.ok(byTitle.has('单周实验'), 'an odd-week class must appear in week 1');
const range = find(tree, (node) => node.props?.['data-lanes-week-range'] !== undefined);
assert.equal(flatten(range).join(''), `${MON} — ${day(6)}`);

// The term-relative week number is what the reference timetable shows; with
// termStart on this Monday the visible week is week 1.
const weekNoEl = find(tree, (node) => node.props?.['data-lanes-week-no'] !== undefined);
assert.ok(weekNoEl, 'the week number is missing even though termStart is set');
assert.equal(weekNoEl.props['data-lanes-week-no'], '1');
assert.equal(flatten(weekNoEl).join(''), 'Week 1');

// A course keeps one accent across the week, so 高等数学 on Monday and Thursday
// must not be told apart by colour churn.
const mathsBlocks = blocks.filter((block) => block.props['data-lanes-week-block'] === '高等数学');
assert.equal(mathsBlocks.length, 2, 'the same course should appear on two days');
assert.equal(mathsBlocks[0].props.style.borderLeftColor, mathsBlocks[1].props.style.borderLeftColor, 'one course must keep one accent');

find(tree, (node) => node.props?.['data-lanes-week-nav'] === 'next').props.onClick();
settle();
assert.ok(dirty, 'the next-week button did not change state');
dirty = false;
tree = render(sidebar.component, { sessionId: 'session-week' });
settle();

const nextBlocks = findAll(tree, (node) => node.props?.['data-lanes-week-block'] !== undefined);
const nextTitles = nextBlocks.map((block) => block.props['data-lanes-week-block']);
assert.ok(nextTitles.includes('高等数学'), 'a class running weeks 1-2 must survive into week 2');
assert.ok(!nextTitles.includes('单周实验'), 'an odd-only class must not appear in week 2');
assert.ok(!nextTitles.includes('CSP 认证'), 'a one-off exam must not repeat');

const nextCanvas = find(tree, (node) => node.props?.['data-lanes-week-canvas'] !== undefined);
assert.equal(nextCanvas.props['data-lanes-week-canvas'], '8-12', `week 2 has classes between 08:10 and 11:40, got ${nextCanvas.props['data-lanes-week-canvas']}`);
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-week-due'] !== undefined).length, 0, 'next week has no due task');
assert.equal(findAll(tree, (node) => node.props?.['data-lanes-week-allday-item'] !== undefined).length, 0, 'a one-off all-day event must not repeat into next week');

const nextRange = find(tree, (node) => node.props?.['data-lanes-week-range'] !== undefined);
assert.equal(flatten(nextRange).join(''), `${day(7)} — ${day(13)}`, 'the range label did not move a week');

console.log('✓ timetable week grid: hour axis, minute-accurate blocks, all-day strip and week filtering passed');
