# Architecture

This is the agreed structure for dsh-lanes: what each layer is responsible for, which way the
arrows may point, and the staged plan for finishing the split. It is a working document — update it
in the same change that moves a module.

## The one rule

**Dependencies point one way: downward, from volatile to stable.** A tool or a route may depend on a
pure helper; a pure helper may never depend on a tool, a route, or the store. When two modules need the
same arithmetic (a week number, a deadline parse), it lives once in a lower layer — never copied "so I
don't have to import".

The test for coupling is blunt: *would fixing one bug force me to remember to change a second file?*
If yes, the two are coupled and the shared logic belongs in a lower layer with one copy.

## Layers

```
┌───────────────────────────────────────────────────────────────────────────┐
│ L4  adaptation    index.js (18 tools) · routes/↔bridge.js · bin/lanes-context│
│                   registers surfaces; contains no ledger arithmetic          │
├───────────────────────────────────────────────────────────────────────────┤
│ L3  use cases     snapshot.js · overview · completion · task-repo (cmds)     │
│                   composes L2 into "add/edit/complete/read the ledger"       │
├───────────────────────────────────────────────────────────────────────────┤
│ L2  domain        task-repo · completion · log · profile · materials ·       │
│                   schedule · milestones · urgency · importance · projection  │
│                   one concern each; depend only on L0/L1                     │
├───────────────────────────────────────────────────────────────────────────┤
│ L1  primitives    frontmatter.js (parse/render) · ledger-markdown.js         │
│                   (index/queue/section text) — pure string ↔ string          │
├───────────────────────────────────────────────────────────────────────────┤
│ L0  foundation    format.js · defaults.js · home.js · holidays.js ·          │
│                   dates.js · context-contract.js — pure, depend on nothing   │
└───────────────────────────────────────────────────────────────────────────┘
        ▲                                                        ▲
   host (DSH)                                              client.js (browser)
   tools/routes/prompt                              HTTP only → /lanes/* routes
```

**The panel boundary is already correct and must stay that way:** `client.js` is a separate
`__ModuleLoader__` module that talks to the host *only* through the ten `/lanes/*` routes. It never
imports `lib/`. That is the cleanest seam in the codebase — protect it.

## Current state (after the first pass)

| Module | Lines | Depends on | Layer |
|---|---|---|---|
| `dates.js` | 123 | defaults | L0 ✅ |
| `frontmatter.js` | 118 | — | L1 ✅ |
| `milestones.js` | 52 | format, dates | L2 ✅ |
| `format.js` / `defaults.js` / `home.js` / `holidays.js` / `context-contract.js` | — | — | L0 ✅ |
| `schedule.js` | 331 | dates, holidays | L2 ✅ (no longer imports store) |
| `materials.js` | 176 | store, dates | L2 ⚠ still needs `appendLog`/`readTask` from store |
| `projection.js` | 216 | milestones, dates, format, and `findRoot`/`STATES`/`LEDGER_DIRS` from store | L2 ⚠ |
| `store.js` | 1428 | defaults, profile, dates, frontmatter, milestones, format | L3 ⚠ still the god module |
| `bridge.js` | 326 | projection, store, profile | L4 |
| `index.js` | 1366 | bridge, context-reader, home, materials, schedule, profile, store | L4 |
| `client.js` | 4391 | (none) — HTTP only | L5 ✅ |

`store.js` re-exports everything that moved (`dates`, `frontmatter`, `milestones`) so no caller broke
during the move. That **compat barrel stays until the callers are migrated**, then it shrinks.

## Decoupling ledger

Done in this pass:

- **`dates.js`** — one copy of `localDay/localStamp/parseDeadline/daysUntil/daysSince/priorityFor/humanAge`
  and `weekNumber`. `schedule.js` and `projection.js` now import the week/deadline math from here.
  This removed the duplicated week-number formula that had to be fixed in two files.
- **`frontmatter.js`** — one copy of the header read/write; the JSON-escaping bug class lives here only.
- **`milestones.js`** — milestone/checklist parse+render; `projection.js` imports it directly instead of
  reaching into `store.js`.
- **`store.js`** shrank by ~210 lines and now spends them on imports, not on duplicated primitives.

## Roadmap (next passes, each keeps the suite green)

1. **Extract `ledger-markdown.js`** — move `parseIndex/renderIndex/parseQueue/renderQueue`,
   `sectionBounds/replaceSection`, `parseResources/renderResources`, `lastRealLine` out of `store.js`.
   These are pure `string → string`/`string → object` transforms and the last big chunk of L1 still
   inside the god module.
2. **Extract the L2 services** from `store.js` one at a time, each behind the compat barrel:
   `log.js` (`appendLog/parseLog/resolveLogRef/logDirectory`), `completion.js`
   (`archivedOutcome/reconcileCompletion/finalize/cmdComplete/cmdArchive/cmdAccept`),
   `task-repo.js` (`readTask/activeTasks/cmdAdd/cmdEdit/cmdStatus/cmdDescribe/cmdList/cmdRemove`),
   `snapshot.js` (`snapshot/overview/checkpointInfo` — the presentation of "what the model sees").
   After this `store.js` is a thin barrel and can be deleted.
3. **Finish decoupling `materials.js` / `projection.js`** — they still need `appendLog`/`readTask`/`findRoot`
   from store. Give them the L1 primitives plus an injected `log`/`path` function, so no domain module
   imports the god module.
4. **Split `index.js`** by domain: `tools/{tasks,schedule,materials,profile,context,admin}.js` registered
   by one `registerTools(ctx)`, and `routes/{projection,complete,profile,task,task-create}.js`; the prompt
   section moves to `prompt.js`. Adding a tool should touch one file plus the docs.
5. **`client.js` under the no-build red line.** The panel must stay a single ESM file (the host loads it
   through `__ModuleLoader__`; multi-file relative `import` is not verified to work and the repo forbids a
   bundler). So decouple *logically*: keep the factory body partitioned by banner comments —
   `§ i18n · § styles · § api(useLedger) · § algorithms(lunar/solar/week) · § views · § register` — with
   the discipline that views call only `useLedger()` and the `/lanes/*` routes, never each other. Any
   pure algorithm the host also owns is mirrored and **locked by a test**.

## Constraints that shape the plan (do not break)

- **No dependencies, no build step, `client.js` shipped as-is.** This rules out a real multi-file
  frontend and any transpile; the panel gets logical layering, not physical.
- **`store.js` stays the only writer of the ledger.** Tools and routes both go through it — that single
  writer is a feature, not coupling to remove.
- **Tests stay host-free and point at `$LANES_ROOT` fixtures.** Every extraction above is proven by
  `npm test` (currently 23 files), which is why the barrel-and-migrate order is safe.
- **The prompt section and docs move together.** Adding/renaming a tool or a template label means
  `docs/tools.md`, the README and the prompt section change in the same commit (AGENTS.md red line).
