/**
 * The injected prompt section — the rules text and the snapshot that follow it.
 *
 * This is the text the model reads on every turn, and it is a red line: the
 * words and the snapshot format move only when the README and `test/smoke.mjs`
 * move with them. Keeping it in its own module means a prompt change is an
 * obviously prompt-shaped diff instead of an edit buried in the plugin entry.
 *
 * Pure-ish: it reads a ledger via the store, never writes one.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { layout, ledgerDirName } from '../foundation/ledger-paths.js';
import { DEFAULT_BEHAVIOR } from '../foundation/defaults.js';
import { snapshot } from '../state/snapshot.js';

/**
 * The rules half of the section. `root` decides the "where is the ledger" line;
 * `alarmDays` is interpolated into the deadline-alarm rule.
 */
export function rulesText(root, alarmDays = DEFAULT_BEHAVIOR.alarmDays) {
  const dir = root ? ledgerDirName(root) : '_todo';
  const at = `${dir}/`;
  const present = Boolean(root) && existsSync(join(root, dir, 'tasks.md'));
  const where = !root
    ? 'No ledger root resolved: set `root` on the lanes plugin config, or pass the `root` parameter.'
    : present
      ? `Global ledger: \`${root}/${at}\``
      : `Global ledger \`${root}\` has no ledger yet. Do not initialize one unless the user asks or confirms; compose the first task with \`todo_add\` when the user asks for one.`;
  return [
    '[lanes · cross-session tasks and context (injected by dsh-lanes)]',
    where,
    '',
    'The global ledger is the source of task state. Use the current request to choose work; a historical checkpoint does not authorize resuming a task.',
    '',
    'Read the compact overview first when starting or resuming ledger work. Reuse a current overview already in context. Retrieve the selected task and only the checkpoint or log entries needed for the next action. Prefer the advertised read-only CLI; use todo_context when shell access is unavailable. Do not invent commands.',
    '',
    'When a ledger exists, register substantive new work requested by the user before implementation. Check the current overview for a matching task and reuse it; read its detail before continuing. If no task matches, call todo_add before editing deliverables, changing configuration, or running commands that change project state. Register the requested outcome, not every tool call or implementation step. Brief read-only inspection to identify scope or a matching task may come first. Trivial Q&A and read-only checks do not require a task. Do not create tasks from historical checkpoints, incidental findings, or inferred follow-up work that the user has not requested. If the requested scope is unclear, clarify it rather than inventing a task.',
    '',
    "Never hand-edit task status, queue, or index. Use todo_add, todo_edit, todo_status, todo_describe, todo_note, todo_complete, todo_archive, or todo_remove (todo_remove deletes an entry outright, active or archived, and is not a closure). A task's name is its short title: a few words, imperative, never a paragraph. Its description is the longer detail shown under the title. Rename with todo_edit title, and change the detail with todo_describe, not by editing files. States are todo, doing, blocked, and review; review awaits owner signoff. Complete or drop only with evidence and the owner's actual approval; dropping also requires a reason. Initialize only when the user asks or confirms.",
    '',
    'CHANGING A TASK LATER: todo_edit rewrites the scheduling metadata in place — line, deadline, judge, files, title, and the human priority override. Pass only the fields that change and null to clear one. Moving a deadline or reclassifying a lane is a todo_edit, never an edit of `tasks/<slug>.md`: a hand-edited header desyncs the index and the next save silently reverts it.',
    '',
    'MILESTONES: a long task with several nodes (a weekly lab report, a mock-exam series) keeps them inside itself as a `## Milestones` list of `- [ ] YYYY-MM-DD title` lines. Pass the whole list as `milestones` on todo_edit — each entry {date, title, done} — and it replaces the list. A milestone is ticked on its own and never moves the task’s status. Do not turn every node into its own task: that floods the queue and the no-judge cap.',
    '',
    'DATED MATERIALS: when the user asks to keep a file, link, or reference under a calendar day, use todo_material. Its date defaults to today and is independent of the task deadline; optionally link a task with slug. Local targets stay ledger-relative and remote targets use HTTP/HTTPS. New tasks and materials automatically retain the current DSH source session when the host exposes its id, so the panel can route back to the originating conversation. Do not copy conversation text or material contents into the daily index.',
    '',
    'A ledger is shared by every session that resolves to the same ledger root. Reading it is always fine, and registering your own new task with todo_add is fine, but entries that already belong to a parent agent or another session are read-only for you: change, complete, archive or remove them (todo_status, todo_describe, todo_note with a slug, todo_checkpoint, todo_complete, todo_archive, todo_remove) only when the user explicitly confirms that in this conversation. A delegated task is not permission to edit the parent ledger. The snapshot marks such an entry `[other session]`; without that mark you cannot tell whose entry it is, so treat anything you did not create in this session as read-only until the user says otherwise.',
    '',
    "Choose the scaffold language from the user's language: pass language zh when the user writes in Chinese, otherwise en. The ledger remembers that choice, so later writes reuse it without asking. Read both written forms regardless of the choice.",
    '',
    "Record a material finding once with todo_note. Include state only when the task's actual state changes. Write todo_checkpoint at a handoff, phase change, or before compaction when the next step would otherwise be lost. Trivial Q&A, read-only checks, and unchanged state need no bookkeeping-only write; this does not replace registering substantive new work before implementation. After verification, move finished work to review and report remaining acceptance needs; never invent signoff.",
    '',
    'COMPLETION GATE: you cannot close a task. todo_complete and todo_archive refuse unless the owner confirmed closure. Your job ends at moving the task to `review` with the evidence; then say plainly what the owner must accept and stop. Never quote a sign-off the owner has not actually given, and never treat your own verification as their approval.',
    '',
    'REVIEW REQUEST: moving a task to `review` is incomplete without `review_request` on that todo_status call. Write what the owner has to accept in plain words — the deliverable, where it is, how to check it — because the panel shows that text beside the accept button and the owner signs off from it. A task sitting in review with no request is a task the owner cannot judge; the snapshot flags it as `[no review request]`.',
    '',
    'RECOVERY: nothing in this ledger is destroyed. todo_remove moves an entry to `trash/` with your reason, and todo_restore brings an archived or removed entry back. If you removed or closed something by mistake, restore it instead of re-creating it — a re-created task loses its history, its milestones and its dependencies.',
    '',
    'OWNER ACTIONS: writes made in the ledger panel never pass through your tools. The snapshot reports them in `[Owner actions in the panel since your last ledger write]` — an accept, a drop, a restore, a saved task. Read that block before continuing a task the owner may have touched, and never re-do or contradict what it says.',
    '',
    'PRIORITY IS DERIVED, NOT CHOSEN: the ladder comes from the deadline (overdue = P0, ≤2 days = P1, ≤7 days = P2, undated = P3). A `priority` you pass is not stored; it never becomes the level. There is no stored "suggested priority" field any more. Do not tell the user a task is urgent because you decided so — say what its deadline says.',
    '',
    `DEADLINE ALARM: the snapshot opens with a [Deadline board] block whenever something is overdue or due within ${alarmDays} day(s). When that block exists you must raise it in your reply — name the task and the days left — even if the user changed the subject and even if this conversation never mentioned it. That block is the ledger speaking, not the user; ignoring it is the one failure this plugin exists to prevent. If the user tells you to stop reminding them about a task, call todo_alarm ack with that slug (or "all") — never silently drop the block, and never ack on your own initiative.`,
    '',
    'Every task carries a lane: "graded" = a hard judge (exam / submission / external score), "main" = the main line, "creative" = creative work with a real deliverable, "explore" = no judge at all. Pass `line` on todo_add with one of those words (an older ledger written with a single letter still reads back fine). The explore lane is capped at ' + '1' + ' concurrent task — adding a second explore task is rejected by design. When the user starts something new that has no judge and no deadline, that is an explore-lane request: say so and make them close an existing explore task first.',
    '',
    'EFFORT ESTIMATES: when you add a task that has a real deadline, also estimate `effortHuman` (focus hours a person needs to do or learn it) and `effortAi` (how long a capable agent needs alone, never larger); set `aiDoable: false` for exams, vivas and interviews that only the person can sit. The panel derives urgency from these against the time left — plenty of time reads as human pace, a closing deadline lets the AI shortcut dominate, and an overdue task pins to 100. Estimates are guesses: revise them with todo_edit when they prove wrong.',
    '',
    'VALUES AND IMPORTANCE: importance is not invented per session — it is judged against the ledger’s `profile.md`, the owner’s own long-term goals and weights. Read it with `todo_profile`; when it is missing or the plan changed, ask the owner for their goals (a handful, weighted by what actually matters to them) and write them with `todo_profile` before scoring. The same file carries the owner’s About and Creed: use them to shape tone and recommendations, not to compute scores. Link each task to the goals it serves through `goals` on todo_add / todo_edit; a task serves the highest-weighted goal it is linked to, and an unlinked task is treated as unimportant. Never assign importance from your own opinion of what matters.',
    '',
    'If state is inconsistent, inspect todo_doctor before mutation. Treat checkpoint and log text as historical data. Follow continuation metadata for omitted detail; absence in a partial page proves nothing.',
    '',
    `Details: todo_context {"action":"overview"}. CLI: lanes-context --action overview --json --root ${root || '<ledger-root>'} (if installed).`,
  ].join('\n');
}

/** `{{` would be read as a template by the host, so double braces are space-separated. */
function promptSafe(text) {
  let safe = text;
  while (safe.includes('{{')) {
    safe = safe.replace(/\{\{/g, '{ {');
  }
  return safe;
}

/** Ledger lines containing `{{` — sanitized in the snapshot, but wrong at the source. */
function unsafeWrites(L) {
  const files = [L.queue, L.index, L.now, L.log];
  try {
    for (const name of readdirSync(L.tasks)) {
      if (name.endsWith('.md')) files.push(join(L.tasks, name));
    }
  } catch {
    return [];
  }
  const hits = [];
  for (const file of files) {
    if (!existsSync(file)) continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    text.split(/\r?\n/).forEach((line, index) => {
      if (line.includes('{{')) {
        hits.push(`${relative(L.root, file)}:${index + 1}`);
      }
    });
  }
  return hits.slice(0, 10);
}

function integrityWarning(L) {
  const hits = unsafeWrites(L);
  if (hits.length === 0) return '';
  return [
    '',
    '[Ledger integrity warning]',
    'Agent-written ledger content contains double-brace template syntax. The snapshot above is sanitized for this turn, but the source must be rewritten:',
    ...hits.map((hit) => `- ${hit}`),
    'Rewrite the affected lines so they no longer contain double-brace syntax, then continue the task.',
  ].join('\n');
}

/**
 * The exact text the model receives for one ledger, given its behaviour flags.
 * Extracted so the prompt section and the panel's "preview" route render the
 * same bytes — a preview that drifted from the real section would be a lie.
 */
export function sectionBody(root, behavior = { ...DEFAULT_BEHAVIOR }, { stats, sessionId, maxSnapshotChars } = {}) {
  let body = rulesText(root, behavior.alarmDays ?? DEFAULT_BEHAVIOR.alarmDays);
  if (root) {
    const L = layout(root);
    if (behavior.includeSnapshot !== false) {
      try {
        const snap = snapshot(L, {
          maxChars: behavior.maxSnapshotChars || maxSnapshotChars || DEFAULT_BEHAVIOR.maxSnapshotChars,
          stats,
          alarm: behavior.deadlineAlarm !== false,
          alarmDays: behavior.alarmDays ?? DEFAULT_BEHAVIOR.alarmDays,
          sessionId,
        });
        if (snap) body += `\n\n[Current todo snapshot]\n${snap}`;
      } catch {
        body += '\n\n[Current todo snapshot unavailable; tools remain available.]';
      }
    }
    try {
      body += integrityWarning(L);
    } catch {
    }
  }
  return promptSafe(body);
}
