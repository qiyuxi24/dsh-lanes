# dsh-lanes

![dsh-lanes banner](https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/banner.png)

[![npm](https://img.shields.io/npm/v/dsh-lanes)](https://www.npmjs.com/package/dsh-lanes) [![release](https://img.shields.io/github/v/tag/qiyuxi24/dsh-lanes?sort=semver)](https://github.com/qiyuxi24/dsh-lanes/tags) [![license](https://img.shields.io/github/license/qiyuxi24/dsh-lanes)](LICENSE)

[English](README.md) | [中文](README_zh.md)

A task ledger for DeepSeek Harness that survives the conversation.

Tasks live in one global `_todo/` directory as plain Markdown, so they outlast a session, a
compaction and a restart. The plugin puts that ledger in front of the model three ways: a prompt
section injected on every step, 18 native `todo_*` tools, and a sidebar panel with a calendar, a
weekly timetable and an Eisenhower matrix.

<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/sidebar-panel.png" width="440" alt="The calendar tab: a month grid with lunar dates, lane-coloured deadline dots and a Month / Week / Timeline switch">

## Why

The usual setup keeps the task list in a skill or `AGENTS.md`. The model has to remember to read it,
and the system `todo_write` list is overwritten every turn, so progress disappears at the first
compaction.

This plugin moves the list somewhere durable and puts it back in the prompt on its own:

- **Always present.** A host-level `systemPrompt.section`, not a file to load, so there is no read
  step to forget.
- **Survives compaction.** State lives in `_todo/`; a snapshot of it is rebuilt on every prompt
  assembly, so a stale session cannot revive a stale list.
- **No shell assembly.** 21 tools with schema validation and readable errors.

## Install

Requires DeepSeek Harness `0.1.0` to `0.2.x` and Node `>= 22`. No dependencies, no build step, no
install script.

```powershell
plugin_manager install_bundle --target "dsh-lanes"
```

Or by hand, from a checkout, or from Git:

```powershell
plugin_manager install_bundle --target "<path-to-plugin>"
plugin_manager install_bundle --target "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

<details>
<summary>Manual copy, and the Web / CLI equivalents</summary>

Copy the directory to `$HOME/.dsh/profiles/<profile>/node_modules/dsh-lanes`, then append this row
to the profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: lanes
      name: './lib/index.js'
```

The same install is available to humans through the Web plugin page ("Add plugin") or the CLI:

```powershell
dsh plugin --profile <profile> add dsh-lanes
```

</details>

Restart DSH after installing or updating: the host half loads at start-up. The panel is plain client
JavaScript and appears after a page refresh.

Every new session then carries a `[lanes · cross-session tasks and context (injected by dsh-lanes)]`
prompt section, and the tool list gains:

`todo_context / todo_list / todo_add / todo_describe / todo_edit / todo_material / todo_schedule /
todo_profile / todo_show / todo_status / todo_complete / todo_archive / todo_remove / todo_note /
todo_checkpoint / todo_snapshot / todo_doctor / todo_init / todo_alarm / todo_restore`

Two rules in that section shape the handoff. Moving a task to `review` carries a `review_request` —
what the owner has to accept and how to check it — and the panel shows that text beside the accept
button, so a sign-off is never a blind click. And because panel writes never pass through the agent's
tools, the injected snapshot reports them in `[Owner actions in the panel since your last ledger write]`
(an accept, a drop, a restore, a saved task) so the agent never re-does what the owner just did.

## The panel

Three views share one tab strip; a gear at its end opens the settings page.

| View | What it shows |
|---|---|
| **Calendar** | Month grid, weekly timetable, or a timeline of long tasks, switched in place. Deadline dots are coloured by lane, hollow dots are classes, and each cell carries the lunar date. |
| **All** | The status board: doing, to do, awaiting review, blocked, with a count each and an Accept button on review rows. |
| **Matrix** | Every active task on urgency against importance, split into four quadrants. Both scores are derived, never typed in. |

<p>
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/all-tab.png" width="330" alt="The All tab: four collapsible status groups with counts, milestone progress on rows, and an Accept button on the review row">
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/matrix.png" width="330" alt="The Matrix tab: a four-quadrant scatter with a count per quadrant and one dot per active task">
</p>

Clicking a task opens its board: state, deadline, milestones you can tick, resources, and the
progress log. The board's **Edit** page writes through the same functions the tools use; the index
and queue are generated from the task files, so they cannot drift. A book launcher below the composer opens the same panel as
a movable, resizable window.

See [docs/panel.md](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md) for the views in
detail, the five host routes and the settings page.

## The ledger

One global `_todo/` directory per machine, at `$DSH_HOME/lanes` unless configured otherwise. The
working directory no longer matters: a task added in one project is visible from every other.

```
_todo/
├── todo.md              queue
├── tasks.md             index
├── tasks/<slug>.md      one task: goal, subtasks, acceptance, progress, blocker, files
├── archived/            closure records, with the sign-off quote
├── schedule.md          classes and meetings; not tasks, no status
├── profile.md           goals and weights, scoring, behaviour switches, colour overrides
├── materials/           dated file and link references, one file per day
└── context/             now.md (current goal) and log.md (append-only)
```

States are `todo`, `doing`, `blocked` and `review`. There is no `done`: `review` means the work is
finished and waiting for the owner, and closing it requires both `evidence` and the owner's own
`signoff`. Only a real completion unblocks a dependent task; `review` does not count.

The scaffold ships in English and Chinese. `todo_init` and `todo_add` take an optional `language`,
the plugin writes that form from then on, and both forms are read back.

## Configure

This row in `cordis.patch.yml` can be adjusted:

```yaml
- id: lanes
  name: './lib/index.js'
  config:
    root: "<ledger-root>"     # optional: pin the ledger root (the dir holding `_todo/`)
    sectionOrder: 180         # prompt section order, default 180
    maxSnapshotChars: 4000    # snapshot size limit, default 4000
```

`$LANES_ROOT` overrides the default location, and `~/.dsh/lanes` is used when `DSH_HOME` is unset.
The behaviour switches (whether to inject the section, include the snapshot, show the deadline
alarm, and how many days ahead it reaches) live in `_todo/profile.md` and are editable from the
panel's settings page. They are read at prompt-assembly time, so a change applies from the next
turn without a restart. Every task, schedule and matrix colour is likewise editable from the
**Appearance** tab: it follows the host theme by default, can be overridden with a theme token or a
custom hex, and is stored in the `## Colors` section of `_todo/profile.md`.

## Documentation

| | |
|---|---|
| [Tools](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/tools.md) | All 21 `todo_*` tools, the ledger format, and the `lanes-context` command line |
| [Panel](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/panel.md) | The three views, the task board, the floating window, and the host routes |
| [Context](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/context.md) | What the injected snapshot contains, how retention works, and the dependency model |
| [Development](https://github.com/qiyuxi24/dsh-lanes/blob/main/docs/development.md) | Repository layout, tests, release checks, and upgrading from `dsh-rails` |

## Verify

No dependencies and no build step; the tests are plain `node` scripts and run without DSH.

```powershell
npm test                 # or: node test/all.mjs, runs every test/*.mjs
node test/smoke.mjs      # one file
node bin/lanes-context.mjs --action overview   # read-only CLI smoke
npm run preflight        # release gate: version, changelog, metadata, no personal paths, clean tree
```

`npm publish` runs `prepublishOnly` (`npm test && npm run preflight`), so a bad version, a missing
CHANGELOG entry, a stray machine path or an uncommitted tree blocks the release instead of shipping.
Tests only ever write to `$LANES_ROOT` fixtures, never the global ledger.

## Uninstall

```powershell
plugin_manager remove_bundle --target dsh-lanes
```

The plugin removes only its own registrations. The `_todo/` directory, including `context/`, is left
untouched.

## License

MIT. Derived from [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger), whose notice is
retained in [LICENSE](LICENSE).
