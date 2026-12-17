/**
 * Ledger administration: creating the scaffold and the periodic review.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of a 1600-line `apply()`. Each factory takes the host bridge helpers
 * it needs (`h`) and returns plain tool definitions; it never resolves a ledger
 * root on its own, so every tool goes through the same `requireRoot`.
 */
import { listArchived } from '../../state/archive.js';
import { localDay } from '../../primitives/dates.js';
import { LANGS, DEFAULT_LANG, resolveLang } from '../../foundation/format.js';
import { setLedgerLang, storedLedgerLang } from '../../primitives/language.js';
import { ensureLayout } from '../../state/ledger-state.js';
import { appendLog, readLog } from '../../primitives/log.js';
import { activeTasks } from '../../primitives/task-io.js';
import { layout } from '../../foundation/ledger-paths.js';
import { readProfile } from '../../domain/profile.js';
import { buildReview } from '../../domain/review.js';

/**
 * The host's active locale id — `zh-CN`, `en-US` — or `null` when this host
 * exposes no `locale` service.
 *
 * Read defensively on purpose. The service is optional (a test double or an
 * older host simply has none), and a probe that threw would turn "I cannot tell
 * the language" into "todo_init is broken". Everything is wrapped, and a null
 * answer falls through to the shipped `en` default.
 */
function hostLocaleTag(ctx) {
  try {
    const locale = ctx?.locale ?? (typeof ctx?.get === 'function' ? ctx.get('locale') : undefined);
    const snapshot = locale?.getLocale?.() ?? locale?.getSnapshot?.();
    return typeof snapshot?.active === 'string' ? snapshot.active : null;
  } catch {
    return null;
  }
}

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createAdminTools(ctx, h) {
  const { requireRoot, sessionCwd, resolveRoot, text, ROOT_PARAM } = h;
  return [
    {
      name: 'todo_init',
      description:
        'Scaffold the ledger at the resolved ledger root (a configured `root`, else the global ledger at `$DSH_HOME/lanes`; pass `root` to pick another directory): `_todo/` (an existing `todo/` repo keeps its name) with todo.md, tasks.md, tasks/, archived/, context/ and AGENTS.md. Call it only when the user asks or confirms.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          root: { type: 'string', description: 'Directory to initialize as repo root; defaults to the session working directory.' },
          language: {
            type: 'string',
            enum: [...LANGS],
            description:
              'Template language for new ledger files: en or zh. Omit it and a new ledger follows the host\'s locale (a Chinese host gets zh); an existing ledger keeps the language it recorded. The choice is remembered for this ledger.',
          },
        },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { root: { type: 'string' }, message: { type: 'string' } },
          required: ['root', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const root = resolveRoot(ctx, sessionCwd(ctx, exec), args.root, { allowCwd: true });
        const L = layout(root);
        // An explicit `language` always wins and is written down. Without one, a
        // ledger that already recorded a language keeps it — re-inheriting on
        // every init would silently flip a deliberately-English ledger on a
        // Chinese host — and a brand-new ledger inherits the host locale instead
        // of opening in English. The fallback is persisted too: `context/language`
        // is what makes the choice durable, so leaving it unwritten would let a
        // ledger created on a locale-less host turn Chinese the next time it is
        // opened on a Chinese one.
        const explicit = LANGS.includes(args?.language) ? args.language : null;
        const chosen = resolveLang(explicit)
          ?? (storedLedgerLang(L) ? null : resolveLang(hostLocaleTag(ctx)) ?? DEFAULT_LANG);
        ensureLayout(L, { scaffold: true, ...(chosen ? { lang: chosen } : {}) });
        if (chosen) setLedgerLang(L, chosen);
        appendLog(L, 'todo_init');
        return Promise.resolve({ root: L.root, message: `created ${L.base} (tasks / archived / context)` });
      },
      presentCall: () => ({ card: 'generic', title: 'Initialize todo/', kind: 'other' }),
    },
    {
      name: 'todo_review',
      description:
        'Read-only periodic review of the ledger for a trailing window (default 7 days): how many tasks were completed, dropped and created, a per-day / per-lane / per-goal breakdown, and what is overdue, due soon or stalled. Returns raw structured data only — write the weekly or annual narrative yourself from it.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          days: { type: 'integer', minimum: 1, maximum: 366, description: 'Trailing window in days (default 7; 365 for an annual review).' },
          ...ROOT_PARAM,
        },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { root: { type: 'string' }, review: { type: 'object' } },
          required: ['root', 'review'],
        },
        render: (_a, v) => text(JSON.stringify(v.review, null, 2)),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        const review = buildReview({
          tasks: activeTasks(L),
          archived: listArchived(L),
          log: readLog(L),
          goals: readProfile(L).goals,
          now: localDay(),
          days: args?.days ?? 7,
        });
        return Promise.resolve({ root: L.root, review });
      },
      presentCall: () => ({ card: 'generic', title: 'Periodic review', kind: 'other' }),
    },
  ];
}
