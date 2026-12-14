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
│ L5  composition   index.js — root resolution, route mounting, registry loop  │
│                   wires the layers; no ledger arithmetic of its own          │
├───────────────────────────────────────────────────────────────────────────┤
│ L4  adaptation    tools/* (21 tools) · prompt.js · routes/* · bin/           │
│                   registers surfaces; shapes I/O, computes nothing           │
├───────────────────────────────────────────────────────────────────────────┤
│ L3  use cases     ledger-state · task-repo · task-edit · completion ·        │
│                   snapshot · archive · export · projection                   │
│                   "add/edit/complete/read/dump the ledger"                   │
├───────────────────────────────────────────────────────────────────────────┤
│ L2  domain        log · profile · materials · schedule · milestones ·        │
│                   urgency · importance · focus · review · alarm · reminders  │
│                   task-fields (the task field validation rules)              │
│                   one concern each; depend only on L0/L1                     │
├───────────────────────────────────────────────────────────────────────────┤
│ L1  primitives    frontmatter.js (parse/render) · ledger-markdown.js         │
│                   (index/queue/section text) · accounting · route-state      │
│                   — pure transforms over plain data                          │
├───────────────────────────────────────────────────────────────────────────┤
│ L0  foundation    format.js · defaults.js · home.js · holidays.js ·          │
│                   dates.js · ledger-paths.js · context-contract.js ·         │
│                   tool-names.js — pure, depend on nothing                    │
└───────────────────────────────────────────────────────────────────────────┘
        ▲                                                        ▲
   host (DSH)                                              client.js (browser)
   tools/routes/prompt                              HTTP only → /lanes/* routes
```

**The panel boundary is already correct and must stay that way:** `client.js` is a separate
`__ModuleLoader__` module that talks to the host *only* through the ten `/lanes/*` routes. It never
imports `lib/`. That is the cleanest seam in the codebase — protect it.

## Current state (after the fifth pass)

| Module | Lines | Depends on | Layer |
|---|---|---|---|
| `defaults.js` / `format.js` / `home.js` / `holidays.js` / `context-contract.js` / `ledger-paths.js` / `tool-names.js` / `slug.js` | — | nothing inside the plugin | L0 ✅ |
| `frontmatter.js` | 116 | — | L1 ✅ |
| `dates.js` | 152 | defaults | L1 ✅ |
| `ledger-markdown.js` | 142 | defaults, format, frontmatter, ledger-paths | L1 ✅ |
| `language.js` | 28 | format | L1 ✅ |
| `task-io.js` | 100 | format, frontmatter, ledger-markdown, language | L1 ✅ |
| `log.js` | 111 | defaults, dates, frontmatter | L1 ✅ |
| `accounting.js` | 86 | tool-names | L1 ✅ |
| `route-state.js` | 42 | — | L1 ✅ |
| `http.js` | 75 | — | L1 ✅ |
| `milestones.js` | 51 | format, dates | L2 ✅ |
| `schedule-parse.js` | 128 | — | L1 ✅ |
| `task-schedule.js` | — | format, schedule-parse | L1 ✅ |
| `timetable-csv.js` | — | schedule-parse | L1 ✅ |
| `timetable-import.js` | — | schedule-parse, task-schedule, ledger-markdown, language, dates, task-io, task-repo | L3 ✅ |
| `schedule.js` | 220 | schedule-parse, task-schedule, dates, frontmatter, holidays, task-io | L2 ✅ |
| `materials.js` | 177 | task-io, log, dates | L2 ✅ |
| `alarm.js` | 75 | defaults, dates, log, task-io, reminders, slug | L2 ✅ |
| `ledger-state.js` | 161 | format, dates, frontmatter, ledger-paths, ledger-markdown, language, task-io, profile | L3 ✅ |
| `task-repo.js` | 316 | ledger-state, task-edit, task-fields, the L1 primitives, profile, slug | L3 ✅ |
| `task-edit.js` | 276 | task-fields, task-io, ledger-state, ledger-markdown, dates, slug | L3 ✅ |
| `task-fields.js` | 107 | dates, format, profile, slug, task-io | L2 ✅ |
| `completion.js` | 155 | task-repo, ledger-state, dates, format, log | L3 ✅ |
| `snapshot.js` | 378 | ledger-state, task-repo, alarm, the L2 domains | L3 ✅ |
| `archive.js` | 140 | task-repo, ledger-state, format, frontmatter, ledger-markdown, slug | L3 ✅ |
| `export.js` | 46 | dates | L3 ✅ |
| `projection.js` | 210 | ledger-paths, task-io, the L2 domain helpers | L3 ✅ |
| `tools/tasks-read.js` | 80 | task-repo, ledger-paths | L4 ✅ |
| `tools/tasks-write.js` | 471 | task-repo, task-edit, completion, archive, ledger-paths | L4 ✅ |
| `tools/context.js` | 284 | task-repo, snapshot, alarm, ledger-state, log, task-io, profile, reminders, context-reader, accounting, route-state | L4 ✅ |
| `tools/profile.js` | 129 | snapshot, profile, log | L4 ✅ |
| `tools/schedule.js` | 101 | schedule, dates | L4 ✅ |
| `tools/admin.js` | 98 | archive, ledger-state, log, language, dates, ledger-paths | L4 ✅ |
| `tools/materials.js` | 73 | materials | L4 ✅ |
| `prompt.js` | 156 | profile, ledger-paths, store-free (snapshot, ledger-state, context-contract) | L4 ✅ |
| `routes/tasks.js` | 161 | task-repo, ledger-paths, slug, http, log | L4 ✅ |
| `routes/records.js` | 211 | completion, archive, export, ledger-paths, slug, http | L4 ✅ |
| `routes/profile.js` | 62 | profile, http | L4 ✅ |
| `routes/panel.js` | 146 | projection, ledger-state, templates, search, ics, ledger-paths, http | L4 ✅ |
| `context-reader.js` | 325 | ledger-paths, ledger-state, snapshot, log, task-io, home, context-contract | L4 ✅ |
| `index.js` | 312 | routes/*, the tools, prompt, accounting, route-state, tool-names, log, ledger-paths | L5 ✅ |

There is **no facade module**. Both barrels the repo used to carry are deleted: `store.js` (the L3
re-export) and `bridge.js` (the panel-route re-export). Each was retired once every importer — the
tools, the routes, the `lanes-context` CLI and all 47 test files — pointed at the module that actually
defines each name. They are deleted, not kept as compatibility barrels: a barrel is exactly the shape
that lets new code say "I need everything" in one import, and `test/single-source.mjs` fails if
`lib/store.js` or `lib/bridge.js` comes back, while `test/dead-code.mjs` fails on any new one.

`index.js` (312 lines) is a composition root: it resolves the ledger root, mounts the routes, installs
the turn log, and runs one registry loop over `lib/tools/*.js`. Adding a tool means adding a definition
to one domain module — not appending 130 lines to `apply()`. The tool order the model reads is pinned
separately in `TOOL_ORDER`, because grouping the definitions by file must not reshuffle the list.

Three other rules now have exactly one home, each enforced by a test rather than by convention:

| Rule | Home | Guard |
|---|---|---|
| What a task slug may be | `lib/slug.js` | `test/single-source.mjs` — no second copy of the pattern |
| The tool-name sets and their order | `lib/tool-names.js` | `test/tool-names.mjs` + `test/single-source.mjs` |
| Week-number arithmetic | `lib/dates.js` (host) + `client.js` (mirror) | `test/client-parity.mjs` sweeps 2500+ dates |
| Milestone parsing, frontmatter decoding | `lib/milestones.js`, `lib/frontmatter.js` | `test/single-source.mjs` |
| Which directory is the ledger | `lib/ledger-paths.js` (`ledgerDirName`) | `test/home.mjs` — a stray empty `_todo/` must not shadow a populated `todo/` |
| The one-way import graph | `test/layering.mjs` (55 modules) | itself |

The layer table is **enforced by `test/layering.mjs`**, which reads these same import edges and fails on
an upward edge or a cycle. A documented rule that nothing checks rots the first time someone takes a
shortcut; this one cannot.

## Decoupling ledger

Done in the first pass:

- **`dates.js`** — one copy of `localDay/localStamp/parseDeadline/daysUntil/daysSince/priorityFor/humanAge`
  and `weekNumber`. `schedule.js` and `projection.js` now import the week/deadline math from here.
  This removed the duplicated week-number formula that had to be fixed in two files.
- **`frontmatter.js`** — one copy of the header read/write; the JSON-escaping bug class lives here only.
- **`milestones.js`** — milestone/checklist parse+render; `projection.js` imports it directly instead of
  reaching into `store.js`.
- **`store.js`** shrank by ~210 lines and now spends them on imports, not on duplicated primitives.

Done in the second pass:

- **The duplicate header decoder is gone.** `projection.js` kept its own regex over the frontmatter and
  that cost two real bugs: a quoted value was decoded twice (`Dr \"Q\" Smith` reached the panel) and
  `priority` / `prioritySource` were never picked up, so a human override read back as the
  deadline-derived level. Both modules now call `frontmatter.readFrontmatter`.
- **`ledger-markdown.js`** — `renderIndex/renderQueue`, `sectionBounds/replaceSection/removeSection`,
  `parseResources/renderResources`, `lastRealLine`, `sectionGuard` and the head constants. Pure
  `string ⇄ string`, zero `node:fs`.
- **`ledger-paths.js`** — `layout/findRoot/ledgerDirName/LEDGER_DIRS/STATES`. Read-only consumers
  (`projection.js`, `ics.js`, `search.js`, `routes/*.js`, `context-reader.js`) now import the tree shape
  from here instead of from the writer. `ledgerDirName` is the **one** rule for "which directory is the
  ledger": a directory holding a `tasks.md` beats one that merely exists, so a stray empty `_todo/`
  cannot shadow a populated `todo/`. `projection.js` used to re-derive that rule inline; the two
  readings disagreed on exactly that root shape, and the panel and the CLI then described different
  ledgers.
- **`language.js` / `task-io.js` / `log.js`** — the scaffold language, the task-file read/write path, and
  the append-only context log. These are what `materials.js`, `search.js` and `ics.js` actually needed
  from `store.js`, so the backward `L2 → L3` edges are gone: **no domain module imports the writer any
  more.**
- **`test/layering.mjs`** — the one-way rule is now a test, not a sentence.

Done in the third pass:

- **`store.js` finished.** The command layer moved out whole, one module per concern: `task-repo.js`
  (create/relabel/retitle/re-status/edit/sections/milestones/resources/progress/trash),
  `completion.js` (the closure gate, the delivery record, dependency promotion, the repeat spawner),
  `snapshot.js` (the injected snapshot, task detail, overview, `doctor`), `archive.js` (archived
  records, trash, restore), `export.js` (JSON bundle, backup file) and `alarm.js` (acknowledgements).
  `store.js` went from 1862 to 108 lines and defined nothing: it was a re-export facade.
- **One home per rule.** "An agent cannot close its own task" is now a property of `completion.js`
  alone, and the doctor's integrity checks of `snapshot.js`; neither is buried in a parser file.

Done in the fourth pass:

- **`index.js` split.** 1632 lines → 308. The 21 tool definitions moved to `lib/tools/` — one module per
  domain (`tasks` 10, `context` 6, `admin` 2, `profile` / `schedule` / `materials` 1 each) — registered
  by one loop. The prompt section moved to `prompt.js`, the tool-call accounting to `accounting.js`, and
  the mounted-surface map to `route-state.js`. The extraction was verified behaviour-preserving by
  diffing the registered tool schemas and the injected section against the previous commit: identical.
- **The tool-name sets are one table.** `TODO_WRITE_TOOLS` / `STATUS_TOOLS` were string literals repeated
  beside the definitions, so a rename silently stopped the write-class accounting from firing.
  `lib/tool-names.js` is now the single copy, and `test/tool-names.mjs` fails when it, the registered set,
  `TOOL_ORDER`, or `docs/tools.md` disagree.
- **The registration order is pinned.** It used to be implied by the order of the definitions in one
  file. Grouping them by domain would have reshuffled the list the model reads every turn, so the order
  is now an explicit `TOOL_ORDER` and the registry sorts by it.
- **`test/layering.mjs` recurses.** It resolved only `lib/*.js`; with `lib/tools/` it now walks the whole
  tree, so an edge from a tool module to a low layer is checked the same as any other.

## Roadmap (next passes, each keeps the suite green)

1. **~~`client.js` logical layering.~~ Done, and enforced.** The panel is a single ESM file, but that is
   a layout choice rather than a host limit: `__ModuleLoader__.load({ id, chunk, deps, factory })`
   accepts package-local chunks, the host serves `client.<name>.js` beside the entry, and both `0.2`
   and `0.3` carry that machinery (`CLIENT_CHUNK_FILE`, `chunkUrl`, `chunkFilesOf`). No plugin
   installed on this machine has exercised it, so splitting is a change to be verified before it is
   relied on — not something the host forbids. Until then the decoupling stays inside the one file and
   the test suite is what makes it real rather than decorative. The factory body carries thirteen `§` sections in dependency
   order — `constants · palette · i18n · http · styles · floating · state · ledger · calendar-math ·
   views-primitives · views · shell · register` — and `test/client-sections.mjs` asserts three things: each banner exists exactly
   once in that order with its one-line description, every top-level declaration sits under some
   banner (only `React`/`h` may precede them), and **no declaration references one from a later
   section**. That last rule was negative-controlled: making a palette const call `Calendar` fails the
   test with `NEGATIVE_CONTROL (§palette) -> Calendar (§views)`. The two mirrors of host maths stay
   separately pinned — `weekIndexOf` against `dates.weekNumber` in `test/client-parity.mjs`.
2. **~~`bridge.js` by route family.~~ Done.** `lib/bridge.js` is deleted. The four families live in
   `lib/routes/tasks.js` / `records.js` / `profile.js` / `panel.js` (62–211 lines each) and
   `index.js` imports each handler from the module that defines it. The moved code was proved
   behaviour-identical first: `test/bridge-golden.mjs` records every body and every handler — both
   mounted and unbound — into `test/bridge-golden.json`, and the snapshot passed on the split
   before the barrel was removed. `test/single-source.mjs` now refuses a revived `bridge.js` barrel
   the same way it refuses `store.js`.
3. **~~`tools/tasks.js` by read/write.~~ Done.** The 10 task tools were one 522-line module where
   `todo_add` spent 103 of its 132 lines on JSON schema and 29 on logic. They now live in
   `lib/tools/tasks-read.js` (80 — `todo_list`, `todo_show`, the two an agent calls before every
   mutation) and `lib/tools/tasks-write.js` (471). The split was proved a pure move before it landed:
   a `git worktree` at the previous commit and the working tree were asked to dump every registered
   tool's `name` / `description` / `parameters` / `output.schema`, and the two 47,341-byte dumps hashed
   identically. `test/layering.mjs` refused the new modules until each was given a declared layer,
   which is the intended behaviour rather than an obstacle.
4. **~~`snapshot.js` by block.~~ Done.** The injected snapshot assembled six unrelated blocks —
   deadline board, next milestone, the lane-D cap, review, owner actions, in-progress — inside one
   166-line function. Three of them are now pure functions beside it (`deadlineBoard`,
   `nextMilestoneBlock`, `laneDBlock`), each taking the live task list and its own window, so
   `snapshot()` assembles instead of formatting. Proven by a six-task fixture whose 1,748-byte output
   hashed identically before and after.
5. **~~`§views` into three bands.~~ Done.** The 41 top-level declarations under one banner were a flat
   list where `Panel` (606 lines) sat next to one-line helpers, so nothing stopped a helper from
   reaching into a view. They now sit in `§views-primitives` (28 — pure helpers, leaf components,
   matrix/calendar maths), `§views` (10 — every view and its dialog) and `§shell` (3 — `Panel`,
   `ComposerLauncher`, `FloatingOverlay`). The existing no-forward-reference rule is the whole
   enforcement: a primitive that reaches a view fails, and so does a view that reaches the shell. The
   split was a pure reordering, checked by multiset-diffing every non-blank body line of the file
   before and after — the only differences were the three new banner descriptions replacing one.

## Constraints that shape the plan (do not break)

- **No dependencies, no build step, `client.js` shipped as-is.** This rules out a real multi-file
  frontend and any transpile; the panel gets logical layering, not physical.
- **There is one write path per concern, not one god module.** Tools and routes both go through the
  command modules (`task-repo.js`, `completion.js`, `archive.js`, …), which share `ledger-state.js` for
  the derived index. That single source of truth is a feature, not coupling to remove.
- **Tests stay host-free and point at `$LANES_ROOT` fixtures.** Every extraction above is proven by
  `npm test` (47 files, including the layering, tool-registry and dead-code checks), which is why the
  barrel-and-migrate order is safe.
- **The prompt section and docs move together.** Adding/renaming a tool or a template label means
  `docs/tools.md`, the README and the prompt section change in the same commit (AGENTS.md red line).
