#!/usr/bin/env node
// One bundle, two host generations: the Source button must reach the
// conversation whether the host offers `uiWorkspace.openSession(id)` (0.3) or
// only `sessions.open(id)` (0.2), and it must go disabled when it offers neither.
//
// This is the assertion that makes the `engines.dsh` range honest. Widening the
// range to `<0.4.0-0` claims both generations work, so both paths get driven
// here against the same `client.js`; a rename in either direction fails loudly
// instead of quietly dropping the button.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (at) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
const today = new Date();
const DAY = keyOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2));

const payload = {
  kind: 'ready',
  root: '/repo',
  counts: { todo: 1 },
  tasks: [
    { slug: 'alpha', description: 'Alpha task', status: 'todo', line: 'graded', deadline: DAY, daysLeft: 2, updated: DAY, sourceSession: 'session-task-source' },
  ],
  timetable: { termStart: '2026-09-01', entries: [], days: [], holidays: [] },
  materials: [
    { date: DAY, id: 'M1', title: 'Design notes', target: 'docs/design.md', slug: 'alpha', sourceSession: 'session-material-source', createdAt: `${DAY} 10:00:00` },
  ],
};

// A re-rendering React shim: the panel holds "which day is picked" in state, so a
// static shim cannot reach the agenda row that carries the Source button.
function makeHost(services) {
  const slotEntries = [];
  const dictionaries = new Map();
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
      return [slot.value, (next) => {
        slot.next = typeof next === 'function' ? next(slot.value) : next;
      }];
    },
    useEffect(effect) {
      pendingEffects.push(effect);
    },
    useCallback: (callback) => callback,
    useMemo: (factory) => factory(),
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
      return () => {};
    },
    bind(namespace) {
      return (key) => dictionaries.get(`${namespace}:en`)?.[key] ?? key;
    },
    getSnapshot: () => ({ active: 'en', revision: 0 }),
    subscribe: () => () => {},
  };

  let moduleDefinition;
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
    fetch: async () => ({ ok: true, json: async () => payload }),
    setInterval: () => 1,
    clearInterval() {},
    AbortController,
    URLSearchParams,
  });

  const plugin = moduleDefinition.factory((name) => (name === 'react' ? React : undefined));
  plugin.apply({
    inject(_names, callback) {
      return callback({
        get: (name) => ({ locale, ...services, sidebarRightTabs: { register: () => () => {} } })[name],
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

  const panel = slotEntries.find((entry) => entry.options.name === 'sidebar.right.pane.tab');
  assert.ok(panel, 'the panel tab did not register');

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

  // Render, drain effects, let the fetch land, then pick the dated day so the
  // agenda (and with it the material row) is on screen.
  const draw = () => {
    let tree = render(panel.component, { sessionId: 'session-compat' });
    for (const effect of pendingEffects.splice(0)) effect();
    return tree;
  };

  return { React, draw, find, pendingEffects };
}

async function sourceButtonFor(services, label) {
  const host = makeHost(services);
  let tree = host.draw();
  await new Promise((tick) => setTimeout(tick, 0));
  tree = host.draw();

  const dayCell = host.find(tree, (node) => node.props?.['data-lanes-day'] === DAY);
  assert.ok(dayCell, `${label}: the dated day is missing, so the agenda cannot be reached`);
  dayCell.props.onClick({ shiftKey: false });
  tree = host.draw();

  const materialRow = host.find(tree, (node) => node.props?.['data-lanes-material-row'] !== undefined);
  assert.ok(materialRow, `${label}: the material row is missing`);
  return host.find(materialRow, (node) => node.props?.['data-lanes-source'] !== undefined);
}

// --- 0.3 host: uiWorkspace wins -------------------------------------------
{
  const calls = [];
  const button = await sourceButtonFor(
    { uiWorkspace: { openSession: async (id) => calls.push(['uiWorkspace', id]) }, sessions: { open: async (id) => calls.push(['sessions', id]) } },
    '0.3 host',
  );
  assert.ok(button, '0.3 host: the Source button is missing');
  assert.equal(button.props.disabled, false, '0.3 host: the Source button must be enabled when uiWorkspace exists');
  await button.props.onClick();
  assert.deepEqual(calls, [['uiWorkspace', 'session-material-source']], '0.3 host: the Source button must open through uiWorkspace.openSession');
}

// --- 0.2 host: sessions.open still works ----------------------------------
{
  const calls = [];
  const button = await sourceButtonFor(
    { sessions: { open: async (id) => calls.push(['sessions', id]) } },
    '0.2 host',
  );
  assert.ok(button, '0.2 host: the Source button is missing');
  assert.equal(button.props.disabled, false, '0.2 host: the Source button must be enabled when sessions.open exists');
  await button.props.onClick();
  assert.deepEqual(calls, [['sessions', 'session-material-source']], '0.2 host: the Source button must fall back to sessions.open');
}

// --- neither: the button degrades instead of throwing ----------------------
{
  const button = await sourceButtonFor({}, 'bare host');
  assert.ok(button, 'bare host: the Source button disappeared instead of degrading');
  assert.equal(button.props.disabled, true, 'bare host: the Source button must be disabled, not silently clickable');
  assert.equal(button.props.onClick, undefined, 'bare host: a disabled Source button must carry no handler');
  assert.match(String(button.props.title), /unavailable|cannot|not/i, 'bare host: the disabled button needs an explanatory title');
}

console.log('✓ host compatibility: uiWorkspace on 0.3, sessions.open on 0.2, disabled when neither exists');
