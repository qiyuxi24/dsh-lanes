# Where dsh-lanes sits

A survey of the task ledgers that coding agents use, written to answer one question: which of
their ideas should this plugin borrow, and which should it deliberately refuse? The comparison
below is the evidence behind the panel's 0.7.7 redesign, especially its timeline.

Surveyed 2026-12-12 from each project's own README, docs or package page. A vendor-written
comparison (Hamloy) is marked as such rather than treated as neutral.

## The short version

dsh-lanes is not a project-management app and not an agent orchestrator. It is a **durable,
owner-signed task ledger that a host injects into every prompt**. Its nearest peers are the
built-in task systems of Claude Code and Codex, and the plugins that give other agents a
file-backed list: `openclaw-tasks`, Taskmaster, Backlog.md, todo-mcp, Ticks and Beads. Linear,
GitHub Issues and Notion solve the team's plan-of-record problem, not the agent's memory problem.

## The comparison set

| Project | Where the list lives | Survives compaction | Cross-session | Dependencies | Owner sign-off | UI |
|---|---|---|---|---|---|---|
| **dsh-lanes** | One global `_todo/` of plain Markdown; a host prompt section is rebuilt every turn | Yes | Yes, every session sees the same ledger | `depends_on`, promoted only by a real completion | **Yes — `review` → accept needs evidence + own words** | Month / week / timeline / matrix / board |
| **Claude Code Task tools** | `~/.claude/tasks/` (the newer `TaskCreate` / `TaskList` / `TaskUpdate`) | Yes, per the docs | Only with `CLAUDE_CODE_TASK_LIST_ID`; otherwise session-scoped | Yes (`addBlockedBy`) | No, the agent closes its own work | `Ctrl+T` list; no calendar or timeline |
| **Claude Code TodoWrite** | The context window | No | No | No | No | In-chat checklist |
| **Codex `update_plan`** | The conversation (a tool call) | Only what the compaction summary keeps | No (resume/fork only) | No | No | Plan in the chat |
| **Cursor agent to-dos / Plan Mode** | To-dos in the chat; Plan Mode writes a markdown file | To-dos no; the plan file yes | The plan file, if pointed at it | No | No | In-chat list; plan file |
| **`openclaw-tasks`** | `tasks/{project}.json` + `plans/{project}.md` | Yes | Within the workspace | `blockedBy` with cascading unblocks | No | No panel; tools only |
| **Taskmaster** | `.taskmaster/tasks/tasks.json` | Yes | Yes (file in repo) | Yes, from a PRD | No (review checkpoints are prose) | CLI / editor chat; no date view |
| **Backlog.md** | One Markdown file per task in the repo | Yes | Yes (git) | Described in tasks, not a graph | Three review checkpoints, agent-driven | Terminal board, local browser board |
| **todo-mcp** | A local SQLite file, reached over MCP | Yes | Yes, across Claude Code / Codex / Cursor | Yes | No | No UI; `context_resume` |
| **Ticks** | One JSON file per task, `tk` CLI | Yes | Yes (git) | `tk ready` / `tk next`; owner per task | Approval / question tasks wait on you | Terminal board on your machine |
| **Beads** | Dolt database in the repo, `bd` CLI | Yes | Yes (git) | Issue graph, atomic claims | Issues labelled for a human | CLI; third-party UIs |
| **HZL** | A local-first task-ledger database (optional cloud backup) | Yes | Yes | Projects + tasks (described) | No | Skill surface, not a calendar |
| **Linear / GitHub Issues / Notion** | Hosted | Yes (the app) | Yes (the team) | Issues / sub-issues / blocks | Review and merge conventions | Rich boards, calendars, roadmaps |

Sources: [Claude Code task tools and compaction](https://todo-mcp.org/resources/ai-agent-task-list-survives-compaction),
[TodoWrite vs Task](https://www.aibuilderclub.com/blog/claude-code-todowrite-vs-task),
[`openclaw-tasks`](https://github.com/ntindle/openclaw-tasks),
[Taskmaster](https://github.com/eyaltoledano/claude-task-master),
[Backlog.md](https://github.com/MrLesk/Backlog.md),
[Hamloy's nine-tracker survey](https://hamloy.com/best-ai-agent-task-tracker) (vendor-authored),
[HZL](https://github.com/tmchow/hzl), [Ticks](https://ticks.sh), [Beads](https://github.com/gastownhall/beads),
[Linear](https://linear.app), [GitHub Issues](https://docs.github.com/en/issues).

## By dimension

### Persistence and compaction

Every serious competitor has converged on the same answer: **put the list outside the chat**. The
built-in systems that keep state in the conversation (TodoWrite, Codex's `update_plan`, Cursor's
to-dos) are the ones that lose it, and their own issue trackers document the failure. dsh-lanes goes
one step further than a file: the host re-assembles the snapshot on every prompt, so there is no
read step to forget and no stale session can revive a stale list. That is the strongest part of
the design and the timeline redesign must not weaken it.

Where dsh-lanes loses: a file in the repo travels with the code and can be reviewed in a PR.
dsh-lanes keeps one global `_todo/` per machine, so a task is not automatically shared with a
teammate or a CI job. That is a deliberate trade for cross-project continuity.

### Delivery into the model's context

`openclaw-tasks` auto-injects an active-task summary on startup; Todo-MCP asks the agent to call
`context_resume`; Backlog.md and Ticks rely on the agent reading the CLI. dsh-lanes is the only one
of these that is a **host-level prompt section**, present on every step, not a load step or a
hook. This is a real advantage, and it is also a constraint: the section is text, so it cannot
replace the panel for anything visual.

### Closure: who is allowed to say "done"

Most peers let the agent mark its own work complete. Backlog.md and Taskmaster add review
checkpoints, but they are prose in a workflow, not a gate in the data model. dsh-lanes is the odd
one: there is no `done` state, only `review`, and closing needs `evidence` plus the owner's own
`signoff`. The panel asks for both in a form before it sends the request, and the route refuses a
closure that arrives without them, so no surface can archive a task on a generated string.
This is the project's identity ("The AI can finish it. It still can't close it.") and every UI
decision should make that boundary visible rather than hide it behind a green check.

### Dependencies and the state machine

Claude Code's Task tools have a real dependency graph and cascade unblocks; `openclaw-tasks` has
`blockedBy`; Ticks has `ready` / `next`; Beads has an issue graph with atomic claims. dsh-lanes has
`depends_on` and a strict rule that **only formal completion promotes a dependent**; `review` does
not count. It is simpler than Beads' claim model, and it deliberately has no leases, owners or
multi-agent claims. That keeps one owner's queue honest, but it is not a multi-agent coordination
system.

### Scoring and prioritization

This is where dsh-lanes has no direct peer. Claude Code, Backlog.md and Ticks give you order; none
of them derives urgency from the time left against *two* effort estimates and turns off the AI
shortcut for work only a person can do. dsh-lanes derives urgency and importance (goal weight plus
dependency leverage), checks SMART readiness from the task's own fields, and rolls goal progress up
as actual-vs-target. Nothing is typed in, so nothing drifts. The cost is that a user cannot simply
"set priority 1"; they have to supply the facts that make the score meaningful. The panel shows the
missing SMART pieces instead of blocking a save, which is the right pressure.

### Time: deadline, schedule and the timeline

Peers treat time as a due date (Taskmaster, Backlog.md) or not at all (Codex, TodoWrite). dsh-lanes
is unusual in deriving a **timetable** from `## Schedule` rules on tasks, keeping the rendered
`schedule.md` as a read-only cache, and layering milestones on top. That is the richest time model
in the set, and the timeline is where it should pay off.

The old timeline did not. It was a vertical multitrack: time top-to-bottom, one 144px column per
task. With more than a handful of tasks it needed horizontal scrolling to see the lanes, the name
was truncated to a few characters, and every track silently used the same colour because the lane
key was uppercased before the lookup. Gantt guidance is blunt about this: keep the view on one
screen, colour with meaning, make milestones a distinct shape, and write task names that answer
"what" ([ONES, six rules](https://ones.com/blog/gantt-chart-guidelines-6-rules-for-readable-timelines)).
The 0.7.7 timeline follows those rules.

### Visualization

Linear, GitHub Projects, Notion and Todoist set the visual bar: a month grid, a week timetable, a
Gantt-like timeline, and a board, all over one dataset. dsh-lanes already has the month grid, the
week timetable and the Eisenhower matrix; the timeline was the weak surface. Two things are worth
copying from the best Gantt implementations and one thing is worth refusing:

- copy the **pinned name rail + shared time ruler**, so a row is readable without opening it;
- copy the **distinct milestone diamond and deadline flag**, so the two kinds of date never blur;
- refuse the **dependency spaghetti**. A personal ledger usually has a handful of real
  predecessors; drawing every soft link would add noise, so the timeline shows nodes and dates,
  not arrows.

### Storage and portability

Plain Markdown is the most portable choice in the set: Backlog.md and a bare `TASKS.md` share it;
Taskmaster and Ticks use JSON; Beads uses Dolt; todo-mcp uses SQLite; Claude Code uses JSON under
the home directory. Markdown costs structure (parsing, escaping, no transactions) and buys
greppability, git diffability, and a text editor as the fallback UI. The panel must therefore never
become the only way to read the ledger; it is a view, not the source of truth.

### Multi-agent coordination

Hamloy, Beads, Ticks and Claude Code's agent teams have claims, owners or file locking. dsh-lanes
has none, by design: one owner, one queue, and an agent that files work for review. If the goal is
"several agents working one board", Beads/Ticks/Hamloy are the better tools. If the goal is "my
agent and I do not lose the thread between sessions", dsh-lanes is leaner.

### Footprint and setup

dsh-lanes has no dependencies, no build step and no install script; the whole panel is plain ESM.
That is rare in this set: todo-mcp is a paid binary, Hamloy is hosted, Taskmaster brings a Node
toolchain and a model call, Claude Code's task tools are tied to a vendor and a model. The no-build
constraint is why the panel is one 6,000-line `client.js` with banner-enforced sections, and it is
worth keeping.

## What this project should borrow, and what it should not

**Borrow**

- The peer consensus on durable state outside the chat — already done, keep it.
- Backlog.md's review checkpoints as *visible* moments in the UI, not just prose.
- Gantt discipline: one screen, meaningful colour, distinct milestones, clear names, a today line.
- Ticks' "what is ready" framing: the panel's Next up / focus strip already does this; the timeline
  should make the next milestone obvious, not every node equally loud.

**Refuse**

- Agent self-closure. It would delete the product's reason to exist.
- Dependency arrows and a critical-path solver. The ledger is personal, and the graph is shallow.
- Multi-agent claims and leases. That is a different product with different failure modes.
- A hosted sync service. Plain Markdown is the portability promise.
- Decorative colour. Lane colour identifies a lane, red means a deadline, and nothing else gets a
  colour without a legend entry.

## Design implications taken into 0.7.7

1. **One screen, no sideways hunt.** The timeline is windowed (2 weeks / 30 days / 3 months / all);
   the fixed windows are fitted to the viewport width, so they never scroll horizontally. "All"
   only scrolls when a plan is longer than the pixels can honestly show.
2. **The row is the unit.** A pinned name rail carries the title, its lane dot, the date range and
   the milestone count; the lane carries a bar, diamonds, a deadline flag and the today line. The
   eye never has to jump to a detail list to know what a row is. Membership is drawn here too: a
   course can own its tests and readings as indented child rows, and a parent without a dated node
   becomes a group row rather than an orphaned relation.
3. **Milestones are diamonds, deadlines are flags, classes are small circles.** Shape carries the
   kind; colour carries the lane; red is reserved for the deadline. The legend names each mark.
4. **Today is a place, not a label.** A tinted column, a line and a cap in the ruler; the Today
   button recenters the window on it.
5. **An event and a range are different things, so they get different shapes.** The default reading
   is an **agenda**: a date-ordered feed with the task name attached, one row per event, grouped by
   week — because most of a real ledger is single dates, and a lane board of one-dot rows is mostly
   empty canvas. A track carrying only timetable blocks has no moment to place, so it is a *range*
   and is compressed into an Ongoing band with a progress rail instead of taking a full row. The
   lane board stays as **By task** for plans that genuinely have spans.
6. **Detail on demand.** Clicking a row expands its node list and an "Open task" action; the
   timeline never becomes a second editor.
7. **Zoom is a ruler, not a second view.** Dragging a block on the ruler brushes that date range;
   the fixed windows remain the coarse scale, while `+` / `−` and Fit give an editor-like fine
   scale. Ticks adapt from months to weeks to days as the scale grows, and Ctrl/Cmd + wheel zooms
   around today instead of requiring a new panel.

These choices protect the same boundary the ledger protects: the agent can lay out the plan, but
the owner still reads it, accepts it and signs it.
