#!/usr/bin/env node
// Choosing the scaffold language when the caller does not name one.
//
// `todo_init` used to default to English unconditionally, which meant a Chinese
// user's task files got `## Goal` / `## Acceptance criteria` headings baked in
// permanently — the choice is written to `context/language` and every later
// write reads it back. The rule this file pins:
//
//   explicit `language`  >  the language the ledger already recorded  >  the host's locale  >  en
//
// The middle term is the one that is easy to get wrong: inheriting on every
// init would flip a deliberately-English ledger the moment it is opened on a
// Chinese host.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.LANES_REMINDERS = 'off';

const plugin = (await import('../lib/index.js')).default;

const assert = (condition, message) => { if (!condition) throw new Error(message); };

/** Apply the plugin against a fixture, optionally with a host `locale` service. */
function mount(root, { locale } = {}) {
  const tools = new Map();
  const services = {
    workingDirectory: { get: () => root },
    sessions: { list: () => [], get: () => undefined },
    tools: { register: (definition) => tools.set(definition.name, definition) },
    systemPrompt: { section: () => {} },
    webServer: { register: () => () => {} },
    on: () => {},
  };
  if (locale !== undefined) services.locale = locale;
  // Same shape the rest of the suite uses: anything not injected throws, which
  // is exactly the condition `hostLocaleTag` has to survive.
  const ctx = new Proxy(services, {
    get(target, key) {
      if (typeof key === 'symbol' || key in target) return Reflect.get(target, key);
      throw new TypeError(`service ${String(key)} is not injected`);
    },
  });
  plugin.apply(ctx, { root });
  return { tools, run: (name, args = {}) => tools.get(name).execute(args, { agent: { session: { id: 'lang-session' } } }) };
}

const fresh = () => {
  const dir = mkdtempSync(join(tmpdir(), 'lanes-lang-'));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
};

const langOf = (dir) => {
  const file = join(dir, '_todo', 'context', 'language');
  return existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
};

const headingOf = (dir, slug) => {
  const file = join(dir, '_todo', 'tasks', `${slug}.md`);
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
};

const withLocale = (active) => ({ getLocale: () => ({ active, locales: [], revision: 1 }) });

// --- a new ledger on a Chinese host opens in Chinese -----------------------
{
  const { dir, cleanup } = fresh();
  try {
    const { run } = mount(dir, { locale: withLocale('zh-CN') });
    await run('todo_init');
    assert(langOf(dir) === 'zh', `a zh-CN host must create a zh ledger, got ${langOf(dir)}`);
    await run('todo_add', { slug: 'zh-task', title: '中文任务' });
    const body = headingOf(dir, 'zh-task');
    assert(body.includes('## 目标'), 'the zh scaffold must use the zh section headings');
    assert(!body.includes('## Goal'), 'the zh scaffold must not fall back to English headings');
  } finally { cleanup(); }
}

// --- an English host, and a host with no locale service at all ------------
for (const [label, options] of [['en-US host', { locale: withLocale('en-US') }], ['no locale service', {}]]) {
  const { dir, cleanup } = fresh();
  try {
    const { run } = mount(dir, options);
    await run('todo_init');
    assert(langOf(dir) === 'en', `${label} must create an en ledger, got ${langOf(dir)}`);
  } finally { cleanup(); }
}

// --- an unrecognised locale falls back to en, not to a crash --------------
{
  const { dir, cleanup } = fresh();
  try {
    const { run } = mount(dir, { locale: withLocale('ja-JP') });
    await run('todo_init');
    assert(langOf(dir) === 'en', `a ja-JP host has no template, so it must fall back to en, got ${langOf(dir)}`);
  } finally { cleanup(); }
}

// --- a locale service that throws must not take todo_init down ------------
{
  const { dir, cleanup } = fresh();
  try {
    const broken = { getLocale() { throw new Error('locale service is not ready'); } };
    const { run } = mount(dir, { locale: broken });
    const out = await run('todo_init');
    assert(out.root, 'todo_init must still succeed when the locale probe throws');
    assert(langOf(dir) === 'en', `a throwing locale probe must fall back to en, got ${langOf(dir)}`);
  } finally { cleanup(); }
}

// --- an explicit language beats the host locale ---------------------------
{
  const { dir, cleanup } = fresh();
  try {
    const { run } = mount(dir, { locale: withLocale('en-US') });
    await run('todo_init', { language: 'zh' });
    assert(langOf(dir) === 'zh', `an explicit zh must beat an en-US host, got ${langOf(dir)}`);
  } finally { cleanup(); }
}

// --- a ledger that already chose en keeps it, even on a Chinese host ------
{
  const { dir, cleanup } = fresh();
  try {
    const first = mount(dir, { locale: withLocale('en-US') });
    await first.run('todo_init');
    assert(langOf(dir) === 'en', 'setup: the first init should have chosen en');

    // Re-init the same ledger through a Chinese host.
    const second = mount(dir, { locale: withLocale('zh-CN') });
    await second.run('todo_init');
    assert(langOf(dir) === 'en', `an existing en ledger must not be flipped by a zh host, got ${langOf(dir)}`);
  } finally { cleanup(); }
}

// --- but an explicit language still converts an existing ledger -----------
{
  const { dir, cleanup } = fresh();
  try {
    const first = mount(dir, { locale: withLocale('en-US') });
    await first.run('todo_init');
    const second = mount(dir, { locale: withLocale('en-US') });
    await second.run('todo_init', { language: 'zh' });
    assert(langOf(dir) === 'zh', `an explicit language must still convert an existing ledger, got ${langOf(dir)}`);
    await second.run('todo_add', { slug: 'converted', title: 'converted' });
    assert(headingOf(dir, 'converted').includes('## 目标'), 'a converted ledger must write zh headings from then on');
  } finally { cleanup(); }
}

// --- the scaffold files exist before the language is chosen, so they must ---
// --- carry the inherited language too, not just the task files ------------
{
  const { dir, cleanup } = fresh();
  try {
    const { run } = mount(dir, { locale: withLocale('zh-CN') });
    await run('todo_init');
    const now = join(dir, '_todo', 'context', 'now.md');
    if (existsSync(now)) {
      const text = readFileSync(now, 'utf8');
      assert(!text.includes('## Goal'), `now.md must be scaffolded in zh, not en: ${text.slice(0, 120)}`);
    }
  } finally { cleanup(); }
}

// --- an explicit language outside the enum is not allowed to silently ------
// --- become English: the schema refuses it, and a caller that bypasses the --
// --- schema falls back to the host instead of forcing a language we did not --
// --- understand ------------------------------------------------------------
{
  const { dir, cleanup } = fresh();
  try {
    const { tools, run } = mount(dir, { locale: withLocale('zh-CN') });
    const schema = tools.get('todo_init').parameters.properties.language;
    assert(Array.isArray(schema.enum) && schema.enum.join(',') === 'en,zh', 'the language schema must enumerate en and zh');
    await run('todo_init', { language: 'klingon' });
    assert(langOf(dir) === 'zh', `an out-of-enum value must fall back to the host locale, got ${langOf(dir)}`);
  } finally { cleanup(); }
}


console.log('✓ ledger language: host locale, existing choice, explicit override, and a throwing probe');
