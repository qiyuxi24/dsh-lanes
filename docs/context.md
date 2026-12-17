# Context

This is the part that makes the ledger survive a compaction, and it is worth knowing exactly what the
model sees.

## The injected snapshot

On each system-prompt assembly the plugin resolves the global ledger root (`$LANES_ROOT`, else
`$DSH_HOME/lanes`) and injects, in this order:

- **Root**, and **Ledger last written: N ago** from the mtime of `tasks.md`.
- **Accounting**: which `todo_*` write came last this session, and how many tool calls and write-class
  operations happened since. At 3 or more writes it adds a warning telling the agent to update the
  ledger before doing more work.
- **Task totals** (four states), then the **[Deadline board]**: up to 8 overdue or within-`alarmDays`
  deadlines with the lane and days left, marked `(raise this in your reply)`.
- **[Next milestone]**: the nearest pending milestone of each task inside a 14-day horizon, at most 3
  lines, so a weekly lab report does not flood the deadline board.
- **[Explore lane]**: how many no-judge tasks exist against the cap, and whether there is room.
- **Awaiting review** (with `(Nd)` days waiting, plus `[no review request]` when the task carries no
  review section) and **Blocked** slugs. A task created in another DSH session is marked
  `[other session]`, or `[bound to a session]` when the host exposes no session id — the ownership rule
  in the prompt section is otherwise unenforceable.
- **[Owner actions in the panel since your last ledger write]**: the marked `panel:` log entries —
  an accept, a drop, a restore, a saved or created task — that came after the last non-panel entry in
  the log. Panel writes never pass through the agent's tools, so this block is the only way the agent
  learns what the owner just did.
- **Progress of doing tasks** (up to 6): the last real line of the task's progress section, 80
  characters at most, and its blocker if any. A state unchanged for 2 or more days is marked
  `(state unchanged for Nd)`, and template placeholders are filtered out.
- The goal and next step from `context/now.md`, and the last 3 log entries with their refs.

The section is assembled from the ledger, not stored in it: every prompt gets a fresh snapshot, so a
stale session cannot revive a stale task list.

## The turn-end log

At every turn end (`agent/turn-stopping`) the plugin counts write-class operations per turn boundary.
At 3 or more it appends a factual log entry (tool calls, writes, state changes) without inventing
semantics. If the turn only wrote notes and never advanced a state, the entry says the state machine
did not advance. A turn that wrote nothing to the ledger and has no task `doing` appends nothing: there
is no drift to record, and the log used to fill with turns that had nothing to say. The snapshot's
`⚠` warning follows the same rule and names the task in progress.

Panel-side writes append their own `panel: …` entries (accept, drop, restore, save, create). They are
the trace the snapshot's owner-action block reads, and they are deliberately distinguishable from the
agent's `todo_*` entries.

It deliberately does not measure from the last `todo_*` write, because a final `todo_note` would
reset the counter and hide a turn that edited many files but left a single note.

## Progressive disclosure

The same actions exist as `lanes-context` subcommands. Nothing returns the whole log by accident: the
index is bounded, and a full entry needs its ref.

```mermaid
flowchart TD
  snapshot["injected snapshot<br/>totals · review and blocked · doing progress<br/>now.md · last 3 log summaries with refs"] --> overview["todo_context overview<br/>tasks.total · log.total · revision"]
  overview --> tasks["action: tasks"]
  overview --> logs["action: logs (limit, cursor)<br/>ref · time · summary"]
  overview --> task["action: task slug"]
  overview --> checkpoint["action: checkpoint"]
  logs --> log["action: log, ref #N<br/>that one entry in full"]
```

`todo_checkpoint` records conclusions, not long excerpts; `todo_note` records small findings; writes
append a trace automatically. After compaction, a new session, or a DSH restart, the next prompt still
carries the snapshot, so work can continue.

Without a `_todo/` directory the plugin only injects the rules and mentions `todo_init`. It never
creates the directory on its own.

## Task dependencies

Tasks can wait for other tasks. Pass `depends_on` (a list of slugs) to `todo_add`, and the task is
created `blocked` with `blocker_cause: dependency` until every predecessor is formally completed. If
the predecessors are already completed, the task is created as `todo` straight away.

```mermaid
graph LR
  spec["Design the API contract<br/>todo"] --> impl["Implement the endpoint<br/>blocked"]
  spec --> form["Wire the form to it<br/>blocked"]
  impl --> notes["Draft the release notes<br/>blocked"]
  form --> notes
  legacy["Migrate the legacy config loader<br/>blocked, manual"]
```

Completing `spec` promotes `impl` and `form` to `todo` in the same call. `notes` stays blocked until
both of its predecessors are completed; one is not enough. `legacy` has no predecessor: its
`blocker_cause: manual` means nothing unblocks it automatically.

- **Completion only.** A predecessor in `review` does not count, and neither does an archived task
  that was dropped instead of completed. Only `todo_close` (outcome complete), or the panel's accept, unblocks.
- **Validated at creation.** Unknown, already-dropped, self-referential and circular predecessors are
  rejected, as is a `dependency` blocker with no predecessor.
- **Repairable.** `todo_context { action: "doctor" }` reports dependency fields that disagree with the archives.

## Repeating tasks

A task can carry a `repeat` rule — `daily`, `weekly` or `monthly` — on `todo_add` or `todo_update`. When
it is **completed**, the ledger spawns the next instance automatically: same title, lane, effort and
goal links, a deadline advanced by the rule (monthly clamps to the target month's last day, so Jan 31
becomes Feb 28/29), and a slug of `<slug>-<date>`. The original is archived as usual, so the series'
history stays in `archived/`. Only a real completion continues the series — a drop stops it. A task
without `repeat` behaves exactly as before, and older ledgers that never set it stay valid.

## The state machine

```mermaid
stateDiagram-v2
  direction LR
  [*] --> todo: todo_add
  [*] --> blocked: todo_add + depends_on
  blocked --> todo: every predecessor completed
  todo --> doing: todo_update / todo_note state
  doing --> blocked: todo_update + blocker_cause
  blocked --> doing: todo_update
  doing --> review: work finished, awaiting sign-off
  todo --> review: todo_update
  review --> archived: todo_close + evidence + signoff
  todo --> archived: todo_close (outcome drop) + reason
  doing --> archived: todo_close (outcome drop) + reason
  archived --> [*]
```

There is no `done`. A closure always carries `evidence` and `signoff`.

## Registering work

When a ledger exists, the prompt instructs the agent to reuse a matching task or call `todo_add` for
substantive new work before editing deliverables, changing configuration, or running state-changing
commands.

Register the requested outcome, not each implementation step. Brief read-only scope inspection may
come first; trivial questions and read-only checks need no task. Unclear scope calls for
clarification, not an invented task. Historical checkpoints and inferred follow-ups do not authorize
new work. A missing ledger is initialized only when the user asks or confirms.

This is prompt guidance, not a runtime execution block and not automatic task creation.

## Language

The scaffold follows the caller's choice. `todo_init` and `todo_add` accept an optional `language`
(`en` or `zh`), and the plugin writes the chosen form for the files of that ledger.

Omit it and the ledger inherits the host's `locale` service — a `zh-CN` host gets a Chinese scaffold —
so a Chinese user does not end up with English section headings written permanently into every task
file. An existing ledger keeps the language it already recorded rather than re-inheriting, and a host
with no `locale` service (or an unrecognised one) falls back to English. The inherited value is written
to `context/language` exactly like an explicit one, so the choice is durable. Precedence is
explicit → recorded → host locale → English.

Both written forms are read, so a ledger written in either language, including one created by an
earlier version, keeps working. Content inside the sections is free-form.

```mermaid
flowchart LR
  init["todo_init / todo_add<br/>language: en or zh, default en"] --> langfile["_todo/context/language"]
  langfile --> tmpl["template(lang)"]
  tmpl --> written["headings · placeholders · index link label<br/>· delivery record fields"]
  written --> files["ledger files"]
  alias["alias table<br/>EN + legacy ZH"] --> read["snapshot · reader · CLI"]
  files --> read
```

## Reminders outside a session

The snapshot's deadline board only reaches the model, so it is silent when you are not in a
conversation. A host-level timer (hourly, plus once about 20 s after start-up) closes that gap: it reads
the global ledger, picks the active tasks due within `alarmDays` (overdue included) that have not been
announced *today* with the same countdown, and shows each as a Windows toast (`powershell.exe` WinRT;
no dependencies). Announced tasks are recorded in `context/reminders.json`, once per day per countdown
value, capped at five per tick, and pruned after 30 days. It never writes a task and never touches
another machine; set `LANES_REMINDERS=off` to disable it (the test runner does).

## Silencing the alarm

The prompt rule says the agent must raise a `[Deadline board]` in its reply, and until now nothing told
it how to stop. `todo_alarm ack <slug>` (or `all`) drops those tasks from the board for `days` days
(default 1) and records it in `context/alarm.json`; `todo_alarm list` shows what is alarming and what
is silenced, and until when. The silence is ledger state, so it survives a new session, and an expired
acknowledgement lets the task alarm again. The agent may only ack when the user asked to stop being
reminded — the rule text says so, because a silently dropped alarm is the failure this plugin exists to
prevent.

## What is not solved

The semantic summary is still written by the model. The plugin turns "the ledger is stale" into a
visible fact and a warning in the prompt; it does not invent conclusions on the model's behalf.

The off-session reminder channel is Windows-only (a no-op elsewhere). Repeating tasks are supported
through the task `repeat` rule; `schedule.md` still models classes and meetings that own your time.
