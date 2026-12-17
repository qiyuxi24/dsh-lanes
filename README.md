# dsh-lanes

<p align="center">
  <img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/banner.png" alt="dsh-lanes: The AI can finish it. It still can't close it.">
</p>

[![npm](https://img.shields.io/npm/v/dsh-lanes?style=flat-square)](https://www.npmjs.com/package/dsh-lanes)
[![release](https://img.shields.io/github/v/tag/qiyuxi24/dsh-lanes?sort=semver&style=flat-square)](https://github.com/qiyuxi24/dsh-lanes/tags)
[![license](https://img.shields.io/github/license/qiyuxi24/dsh-lanes?style=flat-square)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D22-339933?style=flat-square)](https://nodejs.org)
[![for DeepSeek Harness](https://img.shields.io/badge/for-DeepSeek%20Harness-4B7BEC?style=flat-square)](https://github.com/deepseek-ai)
[![standard-readme compliant](https://img.shields.io/badge/readme%20style-standard-brightgreen.svg?style=flat-square)](https://github.com/RichardLitt/standard-readme)

Persistent tasks and context for DeepSeek Harness: an always-on prompt, 21 tools, a derived timetable, and a sidebar panel.

A task ledger that outlives the conversation. Every task lives in one global `_todo/` directory as plain Markdown, so it survives a new session, a compaction and a restart, and it stays readable and greppable with nothing but a text editor.

*The AI can finish it. It still can't close it.* The model does the work, but a task only closes when its owner accepts it, with evidence and a real signature. That boundary is the whole point of the ledger, and the plugin is built so a handoff cannot quietly become a blind click.

## Table of Contents

- [Background](#background)
- [Install](#install)
- [Usage](#usage)
- [Architecture](#architecture)
- [Features](#features)
- [The panel](#the-panel)
- [The ledger](#the-ledger)
- [Configuration](#configuration)
- [Documentation](#documentation)
- [API](#api)
- [Maintainers](#maintainers)
- [Acknowledgements](#acknowledgements)
- [Contributing](#contributing)
- [License](#license)

## Background

The usual setup keeps the task list in a skill or an `AGENTS.md` file. The model has to remember to read it, and the system `todo_write` list is overwritten every turn, so progress disappears at the first compaction.

dsh-lanes moves the list somewhere durable and puts it back into the prompt on its own. Four principles follow from that:

- **Always present.** A host-level `systemPrompt.section`, not a file to load, so there is no read step to forget.
- **Compaction-proof.** State lives in `_todo/`, and a snapshot is rebuilt on every prompt assembly, so a stale session cannot revive a stale list.
- **Native tools.** 21 `todo_*` tools with schema validation and readable errors, instead of hand-assembled shell commands.
- **Owner sign-off.** An agent can move work to `review`, but closing a task needs the owner's own words. Only the owner accepts.

Beyond how it is delivered, the ledger is built around the five **SMART** criteria, and each one has a concrete home: **Specific** in the title, description and subtasks; **Measurable** in the acceptance criteria and milestones; **Achievable** in the `effortHuman` / `effortAi` estimates checked against the focus hours actually available; **Relevant** in the weighted goals of `profile.md`; and **Time-bound** in the deadline. Readiness is derived from those facts — never stored — and the task editor shows what a task still lacks (`SMART 3/5 · missing: measurable, time-bound`) without ever blocking a save. The same applies one level up: each goal in `profile.md` carries a `metric` and a `target` percent, so `goalProgress` reports actual-vs-target and flags a goal that is `met` or past its `horizon` as `overdue`. The `explore` lane is exempt from time-bound by design: it has no judge and no deadline.

## Install

Requires DeepSeek Harness `0.2.3` to `0.3.x` and Node `>= 22`. No dependencies, no build step, no install
script. The lower bound is not cosmetic: `0.2.3` is the first host whose `webServer` admits a request
before dispatching it, so the panel routes are behind that check. On `0.1.x` and `0.2.0`–`0.2.2` they
would be reachable without it, which is why those versions are refused rather than merely untested.

```powershell
plugin_manager install_bundle --target "dsh-lanes"
```

<details>
<summary>Install from a checkout or Git, or copy by hand</summary>

```powershell
plugin_manager install_bundle --target "<path-to-plugin>"
plugin_manager install_bundle --target "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

Manually, copy the directory to `$HOME/.dsh/profiles/<profile>/node_modules/dsh-lanes`, then append this row to the profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: lanes
      name: './lib/index.js'
```

The same install is available through the Web plugin page ("Add plugin") or the CLI:

```powershell
dsh plugin --profile <profile> add dsh-lanes
```

</details>

Restart DSH after installing or updating: the host half loads at start-up. The panel is plain client JavaScript and appears after a page refresh.

## Usage

Installing is the whole setup. Every new session then carries a `[lanes · cross-session tasks and context (injected by dsh-lanes)]` prompt section and gains all 21 tools. The agent reads the ledger through `todo_context` / `todo_list` and writes it through `todo_add`, `todo_status`, `todo_complete` and the rest.

```text
todo_add   title: "Ship v0.8"   line: "B"   deadline: "2026-12-20"   effortHuman: 3
todo_status slug: "ship-v08"   state: "review"   review_request: "Run npm test; check the panel renders."
```

A panel-only workflow works too: create, edit, accept and drop from the sidebar without any tool call.

### CLI

The package installs a `lanes-context` binary for scripts, editors and agents that prefer a shell to a tool call. It prints compact text by default; `--json` prints the same envelope the tools return.

```powershell
lanes-context --action overview
lanes-context --action logs --limit 5
lanes-context --action task --slug ship-v08
```

`--action` is one of `overview` / `tasks` / `task` / `checkpoint` / `logs` / `log`. Exit codes: `0` success (a missing ledger also exits `0` and says so), `1` inconsistent ledger or internal error, `2` invalid arguments.

## Architecture

dsh-lanes is a host plugin with three surfaces over one plain-Markdown ledger. The model never touches files directly: the prompt section and the 21 tools are the only way in, and the browser panel talks to the host over `/lanes/*` routes. Everything funnels into the same writers, so the task files stay the single source of truth.

```mermaid
flowchart LR
  U(["Owner"])
  subgraph DSH["DeepSeek Harness"]
    direction TB
    AG["Agent / model"]
    PS["Prompt section<br/>always injected"]
    TL["21 todo_* tools"]
    RT["/lanes/* routes"]
  end
  LD[("_todo/ ledger<br/>plain Markdown")]
  PN["Sidebar panel<br/>(browser)"]

  U --> AG
  U --> PN
  PS -.-> AG
  AG <--> TL
  TL <--> LD
  PN <--> RT
  RT <--> LD
```

Internally the library keeps a strict one-way dependency rule: arrows point from volatile code down to stable primitives, never back up. Tools and routes may call a use case; a use case may call a domain helper; a helper may never reach upward. `test/layering.mjs` enforces the graph, so the rule cannot silently rot.

```mermaid
flowchart TB
  L5["L5 · composition<br/>index.js"]
  L4["L4 · adaptation<br/>tools · prompt · routes · bin"]
  L3["L3 · use cases<br/>task-repo · completion · snapshot · projection · archive"]
  L2["L2 · domain<br/>profile · schedule · materials · urgency · importance"]
  L1["L1 · primitives<br/>frontmatter · ledger-markdown · dates"]
  L0["L0 · foundation<br/>format · defaults · home · holidays · paths"]
  CL["client.js<br/>(browser, HTTP only)"]
  L5 --> L4 --> L3 --> L2 --> L1 --> L0
  CL -. "/lanes/*" .-> L4
```

The panel boundary is the cleanest seam in the code: `client.js` is a separate `__ModuleLoader__` module that never imports `lib/`. See [docs/architecture.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/architecture.md) for the full layer map and the module table.

### Owner sign-off

The one flow the ledger is built around is the handoff from agent to owner. The model can do the work and file it for review, but only the owner closes it:

```mermaid
sequenceDiagram
  autonumber
  participant A as Agent
  participant L as "_todo/ ledger"
  participant P as Panel
  participant O as Owner
  A->>L: todo_status review (+ review_request)
  L-->>P: projection carries the review request
  P-->>O: accept button, with what to check
  O->>P: Accept
  P->>L: archive with evidence + signoff
  L-->>O: task closed
```

## Features

| Capability | What you get |
|---|---|
| **Always-on prompt** | A host-level prompt section on every step, plus a per-turn snapshot of what is due, in progress and awaiting review. |
| **Compaction-proof state** | The ledger is rebuilt from `_todo/` on every assembly, so a long session never drifts from disk. |
| **21 native tools** | Read, write, schedule, profile, material and review tools, each with JSON schema and readable errors. |
| **Derived scores** | Urgency and importance are computed from deadlines, effort, AI-doability and goal weights. Nothing is typed in, so nothing drifts. |
| **Owner sign-off** | `review` is the only pre-close state, and closing needs both `evidence` and the owner's `signoff`. |
| **Three panel views** | Calendar (month / week / timeline), a status board, and an Eisenhower matrix, all over the same ledger. |
| **Host integration** | Panel routes, conversation deep links through `uiWorkspace.openSession` (falling back to `sessions.open` on older hosts), and a subscribable iCalendar feed of deadlines and classes. |
| **Two languages** | The scaffold ships in English and Chinese, chosen per ledger and read back in either form. |

## The panel

Three views share one tab strip, and a gear at its end opens the settings page.

| View | What it shows |
|---|---|
| **Calendar** | A month grid, a weekly timetable or a timeline, switched in place. The timeline opens on an **agenda** — a date spine grouped by week, one row per event, with the days remaining and an *Ongoing* band for ranges that have no single due date — and flips to a windowed, zoomable lane board for plans with real spans. Deadline dots are coloured by category, hollow dots are classes, and each cell carries the lunar date. |
| **All** | The status board: doing, to do, awaiting review, blocked, each with a count and an Accept button on review rows. |
| **Matrix** | Every active task plotted on urgency against importance and split into four quadrants. Both scores are derived, never typed in. |

<p>
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/sidebar-panel.png" width="440" alt="The calendar tab: a month grid with lunar dates, category-coloured deadline dots and a Month / Week / Timeline switch">
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/all-tab.png" width="330" alt="The All tab: four collapsible status groups with counts, milestone progress on rows, and an Accept button on the review row">
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/matrix.png" width="330" alt="The Matrix tab: a four-quadrant scatter with a count per quadrant and one dot per active task">
</p>

Clicking a task opens its board: state, deadline, milestones you can tick, resources and the progress log. The board's **Edit** page writes through the same functions the tools use, so the index and queue cannot drift from the task files. A book launcher below the composer opens the same panel as a movable, resizable window.

See [docs/panel.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md) for the views in detail, the host routes and the settings page.

## The ledger

One global `_todo/` directory per machine, at `$DSH_HOME/lanes` unless configured otherwise. The working directory no longer matters: a task added in one project is visible from every other.

```
_todo/
├── todo.md              generated queue (rebuilt from tasks/)
├── tasks.md             generated index (rebuilt from tasks/)
├── tasks/<slug>.md      one task: goal, subtasks, acceptance, progress, blockers, resources
├── archived/            closure records, with the sign-off quote
├── schedule.md          derived, read-only timetable cache (rules live on tasks)
├── profile.md           goals and weights, scoring, behaviour switches, colour overrides
├── materials/           dated file and link references, one file per day
└── context/             now.md (current goal), log.md (append-only), backups/
```

States are `todo`, `doing`, `blocked` and `review`. There is no `done`: `review` means the work is finished and waiting for the owner. Only a real completion unblocks a dependent task; `review` does not count.

```mermaid
stateDiagram-v2
  [*] --> todo
  todo --> doing: start
  todo --> blocked: waiting on someone
  doing --> blocked: waiting on someone
  doing --> review: work done
  blocked --> doing: unblocked
  review --> doing: changes requested
  review --> archived: owner accepts (evidence + signoff)
  todo --> archived: dropped (reason)
  archived --> review: undo archive
```

The scaffold ships in English and Chinese. `todo_init` and `todo_add` take an optional `language`, the plugin writes that form from then on, and both forms are read back. Omit it and a **new** ledger follows the host's locale — a Chinese host gets a Chinese scaffold instead of English headings baked into every task file — while an existing ledger keeps the language it already recorded.

### Short names, longer detail

Every task has two levels of text. The `title` is the name: a few words, imperative, kept short so the
board, calendar, matrix and prompt snapshot stay scannable. The `description` is the detailed text and
is shown under the title when you open the task. Rename a task with `todo_edit title`; change the
detail with `todo_describe`. The index, the calendar chips, the prompt snapshot and the iCalendar feed
all use the short title, never the paragraph.

### Manually confirming completion

A task is built to be finished by the agent and closed by you. When the work is ready the agent moves
it to `review` and writes a review request: what to accept, where it is, how to check it. To close it,
open the task and click **Accept** on its review row or its board. The board then asks for two things:
what you actually checked, and a line in your own words. Both are written verbatim into the delivery
record and the task is archived. There is no separate "mark done" step, the agent cannot close a task
on its own, and a request without both fields is refused by the route — so a closure cannot be a click
nobody signed.

<p>
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/signoff-form.png" width="540" alt="The sign-off form on a review task: one field for what the owner checked, one for their own words, and a confirm button">
</p>

## Configuration

This row in `cordis.patch.yml` can be adjusted:

```yaml
- id: lanes
  name: './lib/index.js'
  config:
    root: "<ledger-root>"     # optional: pin the ledger root (the dir holding `_todo/`)
    sectionOrder: 180         # prompt section order, default 180
    maxSnapshotChars: 4000    # snapshot size limit, default 4000
```

`$LANES_ROOT` overrides the default location, and `~/.dsh/lanes` is used when `DSH_HOME` is unset. The behaviour switches (whether to inject the section, include the snapshot, show the deadline alarm, and how many days ahead it reaches) live in `_todo/profile.md` and are editable from the panel's settings page. They are read at prompt-assembly time, so a change applies from the next turn without a restart. Every task, schedule and matrix colour is likewise editable from the **Appearance** tab: it follows the host theme by default, can be overridden with a theme token or a custom hex, and is stored in the `## Colors` section of `_todo/profile.md`.

## Documentation

| | |
|---|---|
| [Tools](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/tools.md) | All 21 `todo_*` tools, the ledger format, and the `lanes-context` command line |
| [Panel](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md) | The three views, the task board, the floating window, and the host routes |
| [Landscape](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/landscape.md) | The nearby agent task ledgers, compared by persistence, closure, scoring and time, and the design choices they justify |
| [Context](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/context.md) | What the injected snapshot contains, how retention works, and the dependency model |
| [Architecture](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/architecture.md) | The layer model, the one-way dependency rule, and the module map |
| [Development](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/development.md) | Repository layout, tests, release checks, and upgrading from `dsh-rails` |

## API

The plugin's public surface is the 21 `todo_*` tools plus the read-only `lanes-context` CLI. Both go through one implementation, so a tool and its CLI action behave the same.

<details>
<summary><strong>All 21 tools</strong></summary>

| Group | Tools |
|---|---|
| Read | `todo_context` · `todo_list` · `todo_show` · `todo_snapshot` · `todo_doctor` · `todo_review` |
| Write | `todo_add` · `todo_describe` · `todo_edit` · `todo_status` · `todo_complete` · `todo_archive` · `todo_remove` · `todo_restore` |
| Schedule and materials | `todo_schedule` · `todo_material` |
| Profile and context | `todo_profile` · `todo_note` · `todo_checkpoint` · `todo_alarm` |
| Setup | `todo_init` |

</details>

Every tool accepts an optional `root` to work on a ledger other than the global one, and `todo_doctor { root: "<ledger-root>" }` is the consistency check. Full signatures and caveats are in [docs/tools.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/tools.md).

## Maintainers

- [@qiyuxi24](https://github.com/qiyuxi24)

## Acknowledgements

- Derived from [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger); its MIT notice is retained in [LICENSE](LICENSE).
- Built on [DeepSeek Harness](https://github.com/deepseek-ai) plugin APIs.
- The banners and screenshots in `assets/` are part of this repository.

## Contributing

Questions, bug reports and feature requests are welcome in the [issue tracker](https://github.com/qiyuxi24/dsh-lanes/issues). Pull requests are accepted.

Before sending a PR, run `npm test`. The tests are host-free and drive the real code paths, so a change that breaks the ledger, the panel or a tool surfaces there first. There are no dependencies and no build step; keep it that way. See [docs/development.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/development.md) and [AGENTS.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/AGENTS.md) for the repository rules.

## License

[MIT](LICENSE) © the dsh-lanes contributors. Derived from [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger); the original MIT notice is retained in the [LICENSE](LICENSE) file.
