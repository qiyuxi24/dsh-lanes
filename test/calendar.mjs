import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

// Headless render check for the sidebar calendar. The client half has no build
// step, so the only way to prove the month grid still renders is to run it
// against a minimal React shim and inspect the element tree.
const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

const TODAY = new Date();
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (at) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
const TODAY_KEY = keyOf(TODAY);
const IN_TWO_DAYS = keyOf(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + 2));

const slotEntries = [];
const tabTypes = [];
const dictionaries = new Map();
let moduleDefinition;

const hookStore = new WeakMap();
let renderingType = null;
let cursor = 0;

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
    }
    const slot = store[index];
    const setter = (next) => {
      slot.value = typeof next === 'function' ? next(slot.value) : next;
    };
    return [slot.value, setter];
  },
  useEffect(effect) {
    return effect();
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
  counts: { todo: 2 },
  tasks: [
    {
      slug: 'csp-signup',
      description: 'CSP signup',
      status: 'todo',
      line: 'graded',
      deadline: IN_TWO_DAYS,
      daysLeft: 2,
    },
    {
      slug: 'no-deadline',
      description: 'Undated chore',
      status: 'todo',
      line: 'explore',
    },
    // Same event as the scheduled class below, registered once as a task too.
    // The month grid must show the deadline marker only — the schedule copy is
    // the same event and must not paint a second marker.
    {
      slug: 'math-final',
      title: 'Higher Mathematics（08:00）',
      description: 'Higher Mathematics（08:00）',
      status: 'todo',
      line: 'graded',
      deadline: TODAY_KEY,
      dueDate: TODAY_KEY,
      daysLeft: 0,
    },
  ],
  // A scheduled class on today with no deadline of its own: the month grid has
  // to show it too, otherwise a full teaching week reads as empty. A second
  // class (Physics) is un-duplicated and must keep its own marker.
  timetable: {
    days: [
      {
        date: TODAY_KEY,
        items: [{ kind: 'course', title: 'Higher Mathematics', start: '08:00', end: '09:40', place: 'A101', allDay: false }],
      },
      {
        date: keyOf(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + 3)),
        items: [{ kind: 'course', title: 'Physics', start: '10:00', end: '11:30', place: 'B202', allDay: false }],
      },
    ],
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
const plugin = moduleDefinition.factory(() => React);
plugin.apply({
  inject(_names, callback) {
    return callback({
      get: (name) => ({ locale, sidebarRightTabs: { register: (d) => (tabTypes.push(d), () => {}) } })[name],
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

// First render starts the subscription; the ledger resource then fills in from
// the async fetch, so give the microtask queue a turn before asserting.
render(sidebar.component, { sessionId: 'session-test' });
await new Promise((resolveTick) => setTimeout(resolveTick, 0));
let tree = render(sidebar.component, { sessionId: 'session-test' });
const visit = (node, predicate) => {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = visit(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  if (typeof node.type === 'function') return visit(render(node.type, node.props), predicate);
  return visit(node.children, predicate);
};

// The calendar is the default view, so the month grid is present on first paint.
const calendar = visit(tree, (node) => node.props?.['data-lanes-calendar'] !== undefined);
assert.ok(calendar, 'the calendar block is not rendered as the default view');
const activeTab = visit(tree, (node) => node.props?.['data-lanes-tab'] === 'calendar');
assert.ok(activeTab, 'the calendar tab is missing');
assert.equal(activeTab.props['aria-pressed'], 'true', 'the calendar view button must start pressed');

const days = [];
const collect = (node) => {
  if (Array.isArray(node)) return node.forEach(collect);
  if (!node || typeof node !== 'object') return;
  if (node.props?.['data-lanes-day']) days.push(node);
  if (typeof node.type === 'function') return collect(render(node.type, node.props));
  collect(node.children);
};
collect(tree);

assert.ok(days.length >= 28 && days.length <= 42, `month grid must hold 28-42 cells, got ${days.length}`);
assert.equal(days.length % 7, 0, 'the month grid must be whole weeks, not a ragged last row');

const todays = days.filter((day) => day.props['data-lanes-day'] === TODAY_KEY);
assert.equal(todays.length, 1, 'today must appear exactly once in the grid');
const todayStyle = JSON.stringify(todays[0]);
assert.match(todayStyle, /--dsw-alias-state-business-primary/, 'today must be marked with the business state token');
assert.match(todayStyle, /"fontWeight":700/, 'today label must keep its emphasized readable style');

const dated = days.find((day) => day.props['data-lanes-day'] === IN_TWO_DAYS);
assert.ok(dated, 'the dated task day is missing from the grid');
assert.match(JSON.stringify(dated), /--dsw-alias-state-error-primary/, 'lane A must paint the marker with the error state token');
assert.equal(dated.type, 'button', 'a selectable day must be a native button');
dated.props.onClick({ shiftKey: false });
tree = render(sidebar.component, { sessionId: 'session-test' });

const outside = days.filter((day) => day.props['data-lanes-outside'] === '');
assert.ok(outside.length > 0, 'adjacent-month days are not rendered, so the first week starts with a hole');
assert.match(JSON.stringify(outside[0]), /--dsw-alias-label-quaternary/, 'adjacent-month days must be dimmed');

assert.match(JSON.stringify(tree), /CSP signup/, 'the selected-day agenda lost the dated task');

// Once another day is picked, today keeps its ring but is no longer filled:
// selection and "today" are two independent visual states.
const collectDays = () => {
  const out = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    if (node.props?.['data-lanes-day']) out.push(node);
    if (typeof node.type === 'function') return walk(render(node.type, node.props));
    walk(node.children);
  };
  walk(tree);
  return out;
};
const dayNumber = (cell) => {
  let hit = null;
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object' || hit) return;
    if (typeof node.type === 'function') return walk(render(node.type, node.props));
    if (node.type === 'span' && node.children.length === 1 && typeof node.children[0] === 'string' && node.props?.style?.borderRadius === '999px') hit = node;
    walk(node.children);
  };
  walk(cell);
  return hit;
};
const pickedToday = collectDays().find((day) => day.props['data-lanes-day'] === TODAY_KEY);
const pickedTodayNumber = dayNumber(pickedToday);
assert.ok(pickedTodayNumber, 'today cell lost its date number after picking another day');
assert.doesNotMatch(JSON.stringify(pickedTodayNumber.props.style), /--dsw-alias-label-on-color/, 'today must revert to a ring once it is no longer the selection');
assert.match(JSON.stringify(pickedTodayNumber.props.style), /boxShadow/, 'today must keep its ring once it is no longer the selection');
const pickedOther = collectDays().find((day) => day.props['data-lanes-day'] === IN_TWO_DAYS);
assert.equal(pickedOther.props['data-lanes-picked'], '', 'the picked day must carry the picked marker');
assert.match(JSON.stringify(dayNumber(pickedOther).props.style), /--dsw-alias-label-on-color/, 'the picked day must be filled');

// Function components are dropped by JSON.stringify, so flatten the tree into
// text first and assert against that.
const flatten = (node, out = []) => {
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
};
const text = flatten(tree, []).join(' ');
assert.match(text, new RegExp(`${IN_TWO_DAYS}`), 'the agenda does not name the selected day');
assert.match(text, /CSP signup/, 'the selected-day agenda does not name the dated task');
assert.match(text, /in 2d/, 'the selected-day agenda does not show the remaining days');
assert.doesNotMatch(text, /Upcoming/, 'the duplicate upcoming list is still rendered');

// Weekday header: seven labels, weekdays dimmed.
const weekdays = [];
const collectWeekdays = (node) => {
  if (Array.isArray(node)) return node.forEach(collectWeekdays);
  if (!node || typeof node !== 'object') return;
  if (node.props?.['data-lanes-weekday'] !== undefined) weekdays.push(node);
  if (typeof node.type === 'function') return collectWeekdays(render(node.type, node.props));
  collectWeekdays(node.children);
};
collectWeekdays(tree);
assert.equal(weekdays.length, 7, `the weekday header must hold 7 labels, got ${weekdays.length}`);
assert.equal(flatten(weekdays[0], []).join(''), 'Mo', 'the first weekday must be Monday');
assert.equal(flatten(weekdays[6], []).join(''), 'Su', 'the last weekday must be Sunday');
assert.match(JSON.stringify(weekdays[5]), /--dsw-alias-label-quaternary/, 'weekend labels must be dimmed');

// Month title must be the loudest thing in the header, with the year beside it.
const monthStyle = source.match(/calendarMonth: \{[^\n]*\n/);
assert.ok(monthStyle, 'calendarMonth style went missing');
const monthSize = Number(monthStyle[0].match(/fontSize: '(\d+)px'/)?.[1]);
assert.ok(monthSize >= 16, `the month title is too small to read at ${monthSize}px`);
assert.match(monthStyle[0], /fontWeight: 7\d\d/, 'the month title needs real weight');

// Lunar calendar: only notable days carry a mark in the narrow sidebar grid.
const lunarCells = days.filter((day) => day.props['data-lanes-outside'] !== '');
assert.ok(lunarCells.length >= 28, 'in-month cells are missing');
// Only notable days carry a mark: festivals, solar terms, and the first day of a
// lunar month. Plain lunar days stay blank so the date number stays readable in
// the narrow sidebar.
const NOTABLE = /^(正月|二月|三月|四月|五月|六月|七月|八月|九月|十月|十一月|腊月|闰.+月|春节|元宵|端午|七夕|中秋|重阳|腊八|小年|元旦|情人节|妇女节|劳动节|儿童节|教师节|国庆节|圣诞节|小寒|大寒|立春|雨水|惊蛰|春分|清明|谷雨|立夏|小满|芒种|夏至|小暑|大暑|立秋|处暑|白露|秋分|寒露|霜降|立冬|小雪|大雪|冬至)$/;
const PLAIN_LUNAR = /^(初[一二三四五六七八九十]|十[一二三四五六七八九]|二十|廿[一二三四五六七八九]|三十)$/;
let notableCount = 0;
let plainCount = 0;
const marksOf = (cell) => {
  const marks = [];
  const collectMarks = (node) => {
    if (Array.isArray(node)) return node.forEach(collectMarks);
    if (!node || typeof node !== 'object') return;
    if (typeof node.type === 'function') return collectMarks(render(node.type, node.props));
    if (node.props?.['data-lanes-lunar-mark'] !== undefined && node.children.length === 1 && typeof node.children[0] === 'string') {
      marks.push(node.children[0]);
    }
    collectMarks(node.children);
  };
  collectMarks(cell);
  return marks;
};
for (const cell of lunarCells) {
  const marks = marksOf(cell);
  for (const mark of marks) {
    if (NOTABLE.test(mark)) notableCount += 1;
    else if (PLAIN_LUNAR.test(mark)) plainCount += 1;
    else assert.fail(`cell ${cell.props['data-lanes-day']} shows "${mark}", which is not a recognised calendar mark`);
  }
}
assert.ok(notableCount > 0, 'no notable day (festival, term, or lunar month start) carries a mark');
assert.equal(plainCount, 0, `plain lunar day names are still rendered on ${plainCount} cells; they crowd the narrow grid`);

// Today's date number is ringed rather than filled, so it stays distinct from
// the solid filled marker used for the selected day. On first paint today is
// also the selection, so it is legitimately filled; the ring appears once a
// different day is picked.
const todayDay = (() => {
  let hit = null;
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object' || hit) return;
    if (typeof node.type === 'function') return walk(render(node.type, node.props));
    if (node.type === 'span' && node.children.length === 1 && node.children[0] === String(TODAY.getDate())) hit = node;
    walk(node.children);
  };
  walk(todays[0]);
  return hit;
})();
assert.ok(todayDay, 'today cell lost its date number');
assert.match(JSON.stringify(todayDay.props.style), /--dsw-alias-state-business-primary/, 'today must be tinted with the business state token');
assert.match(JSON.stringify(todayDay.props.style), /--dsw-alias-label-on-color/, 'today is the default selection, so it must be filled on first paint');

// The header still names the lunar month so the daily lunar date is one glance away.
assert.match(text, /农历/, 'the calendar header lost its lunar month line');

// No hard-coded colours anywhere: the skin contract forbids literals, and a
// literal would break the dark theme. Every colour role lives in DEFAULT_PALETTE.
const paletteBlock = source.match(/const DEFAULT_PALETTE = \{[\s\S]*?\n    \};/);
assert.ok(paletteBlock, 'DEFAULT_PALETTE definition went missing');
assert.doesNotMatch(paletteBlock[0], /#[0-9a-fA-F]{3,8}/, 'DEFAULT_PALETTE must use DSH alias tokens, not hex literals');
const calendarStyles = source.match(/calendar: \{[\s\S]*?dueText: \{[^\n]*\n/);
assert.ok(calendarStyles, 'calendar style block went missing');
assert.doesNotMatch(calendarStyles[0].replace(/--dsw-alias-[a-z0-9-]+/g, ''), /#[0-9a-fA-F]{3,8}/, 'calendar styles must not hard-code hex colours');

// Scheduled classes get their own hollow mark, separate from deadline dots:
// a teaching week must be visible even when nothing is due.
const scheduleDots = [];
const collectSchedule = (node) => {
  if (Array.isArray(node)) return node.forEach(collectSchedule);
  if (!node || typeof node !== 'object') return;
  if (node.props?.['data-lanes-schedule-dot'] !== undefined) scheduleDots.push(node);
  if (typeof node.type === 'function') return collectSchedule(render(node.type, node.props));
  collectSchedule(node.children);
};
collectSchedule(tree);
assert.equal(scheduleDots.length, 1, `the scheduled class marker is missing or duplicated in the month grid (got ${scheduleDots.length})`);
assert.equal(scheduleDots[0].props['data-lanes-schedule-dot'], 'course', 'the class marker must carry its kind');
assert.equal(
  scheduleDots.filter((dot) => /Higher Mathematics/.test(String(dot.props.title))).length,
  0,
  'a class the same event as a same-day task must not paint a second marker',
);
const scheduleStyle = JSON.stringify(scheduleDots[0].props.style);
assert.match(scheduleStyle, /--dsw-alias-label-tertiary/, 'a class marker must use a quiet label token, not a lane colour');
assert.doesNotMatch(scheduleStyle, /--dsw-alias-state-error-primary/, 'a class must never look like a hard deadline');
assert.match(String(scheduleDots[0].props.title), /10:00 Physics/, 'the class marker lost its time and title tooltip');

console.log('✓ task-first tabs, calendar month grid, day agenda, today marker and lane dots passed');
