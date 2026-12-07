import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createArchiveHandler, createBackupHandler, createCompleteHandler, createDropHandler, createExportHandler, createIcsHandler, createInitHandler, createProfileHandler, createProjectionHandler, createRestoreHandler, createSearchHandler, createTaskCreateHandler, createTaskHandler, createTemplatesHandler } from './bridge.js';
import { readContext } from './context-reader.js';
import { globalRoot } from './home.js';
import { addMaterial, readMaterialDay, readMaterials, removeMaterial } from './materials.js';
import { addEntry, byDate, occurrences, removeEntry, scheduleSummary } from './schedule.js';
import { buildReminderText, markAnnounced, readReminderState, reminderCandidates, selectUnannounced, writeReminderState } from './reminders.js';
import { notifyWindows } from './notify-win.js';
import { DEFAULT_BEHAVIOR, readProfile, writeProfile } from './profile.js';
import { buildReview } from './review.js';
import {
  STATES,
  activeTasks,
  appendLog,
  appendTaskProgress,
  cmdAdd,
  cmdDescribe,
  cmdEdit,
  cmdArchive,
  cmdComplete,
  cmdDoctor,
  cmdList,
  cmdRemove,
  cmdSetMilestones,
  cmdShow,
  cmdStatus,
  cmdAlarmAck,
  cmdRestore,
  alarmAcked,
  readAlarmAcks,
  ensureLayout,
  layout,
  ledgerDirName,
  listArchived,
  localDay,
  localStamp,
  readLog,
  setLedgerLang,
  snapshot,
  writeNow,
} from './store.js';

export const name = 'lanes';

let config = {};
export const inject = ['tools', 'systemPrompt', 'webServer', 'sessions', 'workingDirectory'];

const SECTION_NAME = 'lanes';
const SECTION_ORDER = 180;

const routeState = { projection: 'pending', complete: 'pending', profile: 'pending', task: 'pending', taskCreate: 'pending', templates: 'pending', init: 'pending', archive: 'pending', taskDrop: 'pending', taskRestore: 'pending', search: 'pending', export: 'pending', ics: 'pending', backup: 'pending', section: 'pending', promptSection: 'pending' };

function recordRoute(key, error) {
  routeState[key] = error ? `failed: ${String(error?.message ?? error)}` : 'registered';
  if (error) console.error(`[lanes] ${key} registration failed:`, error);
}

function mountRoute(ctx, key, path, handler) {
  try {
    const dispose = ctx.webServer.register({ kind: 'prefix', path, handler });
    recordRoute(key);
    if (typeof dispose === 'function' && typeof ctx.on === 'function') ctx.on('dispose', dispose);
  } catch (error) {
    recordRoute(key, error);
  }
}

function sessionCwd(ctx, holder) {
  const session = holder?.agent?.session;
  const wd = ctx.workingDirectory;
  if (session && typeof wd?.get === 'function') {
    try {
      const dir = wd.get(session);
      if (typeof dir === 'string' && dir) return dir;
    } catch {
      return process.cwd();
    }
  }
  return process.cwd();
}

/** DSH has used both object and scalar session handles across host surfaces. */
function sessionIdOf(holder) {
  const session = holder?.agent?.session;
  const candidates = [
    typeof session === 'string' ? session : undefined,
    session?.id,
    session?.sessionId,
    session?.key,
    holder?.agent?.sessionId,
    holder?.sessionId,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate.trim() || /\r|\n/.test(candidate)) continue;
    return candidate.trim().slice(0, 300);
  }
  return undefined;
}

/**
 * The ledger root, in priority order: an explicit `root` argument, the mounted
 * `config.root`, `$LANES_ROOT`, then the global default `$DSH_HOME/lanes`.
 *
 * There is no upward search any more. A ledger that moves with the working
 * directory silently splits into one ledger per project; this one is global so
 * a task registered from anywhere shows up everywhere.
 */
function resolveRoot(ctx, cwd, explicit, { allowCwd = false } = {}) {
  if (typeof explicit === 'string' && explicit.trim()) return layout(explicit.trim()).root;
  const configured = config.root;
  if (typeof configured === 'string' && configured.trim()) return layout(configured.trim()).root;
  const home = globalRoot();
  if (typeof home === 'string' && home.trim()) return layout(home).root;
  if (allowCwd && typeof cwd === 'string' && cwd.trim()) return layout(cwd).root;
  return undefined;
}

function requireRoot(ctx, exec, args, options) {
  const cwd = sessionCwd(ctx, exec);
  const root = resolveRoot(ctx, cwd, args?.root, options);
  if (!root) {
    throw new Error('No ledger root resolved: set `root` on the lanes plugin config, or pass the `root` parameter.');
  }
  return layout(root);
}

const TODO_WRITE_TOOLS = new Set([
  'todo_add',
  'todo_describe',
  'todo_edit',
  'todo_material',
  'todo_schedule',
  'todo_profile',
  'todo_status',
  'todo_note',
  'todo_checkpoint',
  'todo_complete',
  'todo_archive',
  'todo_remove',
  'todo_init',
]);

const STATUS_TOOLS = new Set(['todo_add', 'todo_status', 'todo_complete', 'todo_archive']);

const WRITE_CLASS_TOOLS = new Set([
  'write',
  'edit',
  'shell',
  'pwsh',
  'bash',
  'run_code',
  'apply_patch',
  ...TODO_WRITE_TOOLS,
]);

function sessionAccounting(holder) {
  const session = holder?.agent?.session;
  if (!session || typeof session.snapshotEvents !== 'function') return undefined;
  let events;
  try {
    events = session.snapshotEvents();
  } catch {
    return undefined;
  }
  if (!events || typeof events[Symbol.iterator] !== 'function') return undefined;
  const calls = [];
  for (const ev of events) {
    if (!ev || ev.type !== 'tool/call') continue;
    const name = (ev.data && ev.data.name) || ev.name;
    if (typeof name === 'string' && name) calls.push({ name, time: ev.time });
  }
  let lastIndex = -1;
  for (let i = 0; i < calls.length; i++) if (TODO_WRITE_TOOLS.has(calls[i].name)) lastIndex = i;
  const after = calls.slice(lastIndex + 1);
  return {
    hasTodoWrite: lastIndex >= 0,
    lastTodoName: lastIndex >= 0 ? calls[lastIndex].name : undefined,
    lastTodoTime: lastIndex >= 0 ? calls[lastIndex].time : undefined,
    callsSince: after.length,
    writesSince: after.filter((c) => WRITE_CLASS_TOOLS.has(c.name)).length,
  };
}

function turnAccounting(holder) {
  const session = holder?.agent?.session;
  if (!session || typeof session.snapshotEvents !== 'function') return undefined;
  let events;
  try {
    events = session.snapshotEvents();
  } catch {
    return undefined;
  }
  if (!events || typeof events[Symbol.iterator] !== 'function') return undefined;
  let calls = 0;
  let writes = 0;
  let todoWrites = 0;
  let statusWrites = 0;
  for (const ev of events) {
    if (!ev) continue;
    if (ev.type === 'turn/start') {
      calls = 0;
      writes = 0;
      todoWrites = 0;
      statusWrites = 0;
      continue;
    }
    if (ev.type !== 'tool/call') continue;
    const name = (ev.data && ev.data.name) || ev.name;
    if (typeof name !== 'string' || !name) continue;
    calls += 1;
    if (WRITE_CLASS_TOOLS.has(name)) writes += 1;
    if (TODO_WRITE_TOOLS.has(name)) todoWrites += 1;
    if (STATUS_TOOLS.has(name)) statusWrites += 1;
  }
  return { calls, writes, todoWrites, statusWrites };
}

const text = (t) => [{ type: 'text', text: t }];

const ROOT_PARAM = {
  root: { type: 'string', description: 'Ledger root (a directory containing `_todo/` or `todo/`). Omit to use the global ledger at `$DSH_HOME/lanes`.' },
};

function register(ctx, definition) {
  try {
    ctx.tools.register(definition);
  } catch {
    return;
  }
}

function rulesText(root, alarmDays = DEFAULT_BEHAVIOR.alarmDays) {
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
    "Never hand-edit task status, queue, or index. Use todo_add, todo_edit, todo_status, todo_describe, todo_note, todo_complete, todo_archive, or todo_remove (todo_remove deletes an entry outright, active or archived, and is not a closure). The one-line label the panel shows for a task is its description: change it with todo_describe, not by editing files. States are todo, doing, blocked, and review; review awaits owner signoff. Complete or drop only with evidence and the owner's actual approval; dropping also requires a reason. Initialize only when the user asks or confirms.",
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
    'Every task carries a lane: line A = a hard judge (exam / submission / external score), B = the main line, C = creative work with a real deliverable, D = no judge at all. Pass `line` on todo_add. line D is capped at ' + '1' + ' concurrent task — adding a second D task is rejected by design. When the user starts something new that has no judge and no deadline, that is a D-lane request: say so and make them close an existing D task first.',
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

function promptSafe(text) {
  let safe = text;
  while (safe.includes('{{')) {
    safe = safe.replace(/\{\{/g, '{ {');
  }
  return safe;
}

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
function sectionBody(root, behavior = { ...DEFAULT_BEHAVIOR }, stats, sessionId) {
  let body = rulesText(root, behavior.alarmDays ?? DEFAULT_BEHAVIOR.alarmDays);
  if (root) {
    const L = layout(root);
    if (behavior.includeSnapshot !== false) {
      try {
        const snap = snapshot(L, {
          maxChars: behavior.maxSnapshotChars || config.maxSnapshotChars || DEFAULT_BEHAVIOR.maxSnapshotChars,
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

function renderSection(ctx, context) {
  try {
    const cwd = sessionCwd(ctx, context);
    const root = resolveRoot(ctx, cwd, undefined);
    let behavior = { ...DEFAULT_BEHAVIOR };
    if (root) {
      try {
        behavior = readProfile(layout(root)).behavior ?? { ...DEFAULT_BEHAVIOR };
      } catch {
        // A broken profile must not take the prompt section down with it.
      }
      // The owner switched the whole lanes section off in Settings.
      if (behavior.injectPrompt === false) return '';
    }
    return sectionBody(root, behavior, sessionAccounting(context), sessionIdOf(context));
  } catch {
    return '[lanes · section unavailable]\nThe prompt section could not be rendered; todo tools remain available.';
  }
}

export function apply(ctx, incoming = {}) {
  config = incoming;

  try {
    ctx.systemPrompt.section({
      name: SECTION_NAME,
      order: config.sectionOrder ?? SECTION_ORDER,
      text: (context) => renderSection(ctx, context),
    });
    recordRoute('promptSection');
  } catch (error) {
    recordRoute('promptSection', error);
  }

  const loggedTurns = new Map();

  // The panel and the tools read the same root. `rootFor` is evaluated per
  // request so a config change takes effect without remounting the routes.
  const rootFor = () => resolveRoot(ctx, sessionCwd(ctx), undefined);

  mountRoute(ctx, 'projection', '/lanes/projection', createProjectionHandler({ rootFor }));

  mountRoute(ctx, 'complete', '/lanes/complete', createCompleteHandler({ rootFor }));

  mountRoute(ctx, 'profile', '/lanes/profile', createProfileHandler({ rootFor }));

  mountRoute(ctx, 'task', '/lanes/task', createTaskHandler({ rootFor }));

  mountRoute(ctx, 'taskCreate', '/lanes/task-create', createTaskCreateHandler({ rootFor }));
  mountRoute(ctx, 'templates', '/lanes/templates', createTemplatesHandler());

  mountRoute(ctx, 'init', '/lanes/init', createInitHandler({ rootFor }));

  mountRoute(ctx, 'archive', '/lanes/archive', createArchiveHandler({ rootFor }));

  mountRoute(ctx, 'taskDrop', '/lanes/task-drop', createDropHandler({ rootFor }));
  mountRoute(ctx, 'taskRestore', '/lanes/task-restore', createRestoreHandler({ rootFor }));
  mountRoute(ctx, 'search', '/lanes/search', createSearchHandler({ rootFor }));

  mountRoute(ctx, 'export', '/lanes/export', createExportHandler({ rootFor }));
  mountRoute(ctx, 'ics', '/lanes/ics', createIcsHandler({ rootFor }));

  mountRoute(ctx, 'backup', '/lanes/backup', createBackupHandler({ rootFor }));

  // Preview route: the exact section text the model receives for this ledger,
  // so the panel's Settings page can show it instead of guessing.
  mountRoute(ctx, 'section', '/lanes/section', (req, res) => {
    const answer = (status, body) => {
      try {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      } catch {
        // the response already closed
      }
    };
    try {
      const root = rootFor();
      let behavior = { ...DEFAULT_BEHAVIOR };
      if (root) {
        try {
          behavior = readProfile(layout(root)).behavior ?? { ...DEFAULT_BEHAVIOR };
        } catch {
          // a broken profile falls back to the defaults
        }
      }
      if (behavior.injectPrompt === false) {
        answer(200, { ok: true, kind: 'section', root: root ?? null, enabled: false, text: '' });
        return;
      }
      answer(200, { ok: true, kind: 'section', root: root ?? null, enabled: true, text: sectionBody(root, behavior) });
    } catch (error) {
      answer(500, { ok: false, kind: 'error', message: String(error?.message ?? error) });
    }
  });

  try {
    ctx.on('agent/turn-stopping', (payload) => {
    try {
      const session = payload?.agent?.session;
      const stats = turnAccounting(payload);
      if (!stats || stats.writes < 3) return;
      const root = resolveRoot(ctx, sessionCwd(ctx, payload), undefined);
      if (!root) return;
      const key = String(session?.id ?? 'unknown');
      if (loggedTurns.get(key) === payload.turn) return;
      const L = layout(root);
      // Three write-class operations is only ledger drift when the ledger has
      // something in progress. A turn that only edited files while nothing is
      // `doing` used to append a "no ledger update this turn" entry nobody asked
      // for, so the log filled with turns that had nothing to record.
      const inProgress = activeTasks(L).filter((task) => task.meta.status === 'doing').map((task) => task.meta.slug);
      if (stats.todoWrites === 0 && inProgress.length === 0) return;
      loggedTurns.set(key, payload.turn);
      const ledgerNote =
        stats.todoWrites === 0
          ? `no ledger update this turn while ${inProgress.slice(0, 3).join(', ')} is in progress`
          : stats.statusWrites === 0
            ? `ledger note only (${stats.todoWrites} write), state unchanged`
            : `state advanced ${stats.statusWrites}x`;
      appendLog(
        L,
        `[turn ${payload.turn}] ${stats.calls} tools (${stats.writes} write-class); ${ledgerNote}`,
      );
    } catch {
      return;
    }
    });
  } catch {
  }

  // Off-conversation reminders: an hourly, unref'd timer that turns due tasks
  // into Windows toasts, so a deadline can reach the user when they are not in a
  // session. It reads the global ledger and a small state file; it never writes
  // tasks. `LANES_REMINDERS=off` disables it (the test runner sets this).
  let effectFn;
  try {
    effectFn = ctx.effect;
  } catch {
    effectFn = undefined;
  }
  if (typeof effectFn === 'function') {
    try {
      effectFn(() => {
        const tick = () => {
          try {
            if (process.env.LANES_REMINDERS === 'off' || process.platform !== 'win32') return;
            const root = globalRoot();
            if (!root) return;
            const L = layout(root);
            if (!existsSync(L.index)) return;
            const behavior = readProfile(L)?.behavior ?? {};
            if (behavior.deadlineAlarm === false) return;
            const alarmDays = Number.isFinite(behavior.alarmDays) ? behavior.alarmDays : DEFAULT_BEHAVIOR.alarmDays;
            const candidates = reminderCandidates(activeTasks(L), { alarmDays });
            const state = readReminderState(L);
            const due = selectUnannounced(candidates, state, { limit: 5 });
            if (!due.length) return;
            for (const candidate of due) {
              const message = buildReminderText(candidate);
              notifyWindows(message.title, message.body);
            }
            writeReminderState(L, markAnnounced(state, due));
          } catch {
            // a reminder tick must never disturb the host
          }
        };
        const timer = setInterval(tick, 60 * 60 * 1000);
        if (typeof timer.unref === 'function') timer.unref();
        const first = setTimeout(tick, 20 * 1000);
        if (typeof first.unref === 'function') first.unref();
        return () => {
          clearInterval(timer);
          clearTimeout(first);
        };
      });
    } catch {
      // a host without effect() simply gets no background reminders
    }
  }

  register(ctx, {
    name: 'todo_context',
    description:
      'Read ledger context through bounded selectors instead of whole files: action=overview | task | checkpoint | logs | log. Every response carries status, coverage and revision so a stale read is detectable. Read overview first, then only the selector the next action needs.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: ['overview', 'task', 'checkpoint', 'logs', 'log'],
          description: 'Selector: overview (counts and pointers), task (one task detail), checkpoint (current context), logs (directory page), log (one entry).',
        },
        slug: { type: 'string', description: 'Task slug; required for action=task.' },
        ref: { type: 'string', description: 'Log reference for action=log: #N (stable id) or L<n> (position).' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Entries or rows to return (default 5).' },
        cursor: { type: 'string', description: 'Opaque cursor from a previous logs response to continue paging.' },
        ...ROOT_PARAM,
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { root: { type: 'string' }, envelope: { type: 'object' } },
        required: ['root', 'envelope'],
      },
      render: (_a, v) => text(JSON.stringify(v.envelope, null, 2)),
    },
    execute(args, exec) {
      const cwd = sessionCwd(ctx, exec);
      const root = resolveRoot(ctx, cwd, args?.root);
      return Promise.resolve({
        root: root ?? '',
        envelope: readContext({ ...args, cwd, root: root ?? args?.root }),
      });
    },
    presentCall: () => ({ card: 'generic', title: 'Read ledger context', kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_list',
    description:
      'List ledger tasks and their states (todo / doing / blocked / review). Call it first to read real state; never infer tasks from memory.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        status: { type: 'string', enum: [...STATES], description: 'Show one state only.' },
        ...ROOT_PARAM,
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { root: { type: 'string' }, listing: { type: 'string' } },
        required: ['root', 'listing'],
      },
      render: (_a, v) => text(`todo @ ${v.root}\n${v.listing}`),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      return Promise.resolve({ root: L.root, listing: cmdList(L, { status: args.status }) });
    },
    presentCall: () => ({ card: 'generic', title: 'List todos', kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_show',
    description: 'Print one task detail (goal / subtasks / acceptance / progress / blocker / resources).',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string', description: 'kebab-case task slug.' },
        ...ROOT_PARAM,
      },
      required: ['slug'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { slug: { type: 'string' }, content: { type: 'string' } },
        required: ['slug', 'content'],
      },
      render: (_a, v) => text(v.content),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      return Promise.resolve({ slug: args.slug, content: cmdShow(L, args.slug) });
    },
    presentCall: (args) => ({ card: 'generic', title: `Show ${args.slug}`, kind: 'read' }),
  });

  register(ctx, {
    name: 'todo_add',
    description:
      'Create a task: write tasks/<slug>.md detail, register it in tasks.md, add it to the todo.md queue. The slug must be unique kebab-case. Pass depends_on to make the task wait for predecessors; it is created as todo when they are already completed, otherwise blocked with blocker_cause dependency and unblocked automatically once they complete. When DSH exposes the current session id, the task retains it as sourceSession for conversation routing.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string', description: 'Unique kebab-case id, e.g. stage-interview.' },
        title: { type: 'string', description: 'One-line title.' },
        description: {
          type: 'string',
          description: 'One-line description the panel shows for this task; falls back to the title when omitted.',
        },
        status: { type: 'string', enum: [...STATES], description: 'Initial state; defaults to todo.' },
        files: { type: 'array', items: { type: 'string' }, description: 'Related file paths.' },
        depends_on: {
          type: 'array',
          items: { type: 'string' },
          description: 'Slugs this task waits for; each must exist and not be dropped.',
        },
        blocker_cause: {
          type: 'string',
          enum: ['dependency', 'manual'],
          description: 'Why the task is blocked; required when depends_on is set.',
        },
        line: {
          type: 'string',
          enum: ['A', 'B', 'C', 'D'],
          description:
            'Which lane this line belongs to. A = has a hard judge (exam, deadline, external score). B = main line (applications / internship). C = creative work with a real deliverable. D = no judge at all (tinkering). D is capped at 1; adding a second D task fails.',
        },
        deadline: {
          type: 'string',
          description: 'Hard due date as YYYY-MM-DD. Drives the countdown board and the calendar; a task without one never appears there.',
        },
        judge: {
          type: 'string',
          description: 'Who scores this task — the exam rank, the recruiter, the reader. Required in spirit for line D: write "none" there.',
        },
        priority: {
          type: 'string',
          enum: ['P0', 'P1', 'P2', 'P3', 'P4'],
          description:
            'Optional guess only. The real level is computed from the deadline (overdue P0 / ≤2d P1 / ≤7d P2 / undated P3) and stored separately; a model-supplied value never becomes the level.',
        },
        urgency: {
          type: 'number',
          minimum: 0,
          maximum: 100,
          description: 'How time-critical the task is, 0–100 (float ok). Drives the x axis of the panel’s Eisenhower matrix; 50 and above reads as urgent.',
        },
        importance: {
          type: 'number',
          minimum: 0,
          maximum: 100,
          description: 'How much the outcome matters, 0–100 (float ok). Drives the y axis of the panel’s Eisenhower matrix; 50 and above reads as important.',
        },
        effortHuman: {
          type: 'number',
          exclusiveMinimum: 0,
          maximum: 100000,
          description: 'Hours a person needs to do (or learn) this task, in focus hours. The panel uses it, with effortAi, to derive urgency from the time left. Estimate it when creating the task.',
        },
        effortAi: {
          type: 'number',
          exclusiveMinimum: 0,
          maximum: 100000,
          description: 'Hours a capable agent needs to do this task alone, in focus hours. Never larger than effortHuman. Ignored when aiDoable is false.',
        },
        aiDoable: {
          type: 'boolean',
          description: 'Whether an agent can do this task at all. False for exams, vivas and interviews that only the person can sit — the AI shortcut then does not exist. Defaults to true.',
        },
        goals: {
          type: 'array',
          maxItems: 5,
          items: { type: 'string' },
          description: 'Ids from the ledger’s `profile.md` goals that this task serves, e.g. ["g-career"]. Importance is judged by the highest weight among them; leave empty for an unlinked task.',
        },
        repeat: {
          type: 'string',
          enum: ['none', 'daily', 'weekly', 'monthly'],
          description: 'Make this a repeating task: when it is completed, the next instance is created automatically with the deadline advanced by this rule. Omit or "none" for a one-off task.',
        },
        language: {
          type: 'string',
          enum: ['en', 'zh'],
          description:
            'Template language for new ledger files: en or zh. Defaults to en; pass zh only when the user writes in Chinese. The choice is remembered for this ledger.',
        },
        ...ROOT_PARAM,
      },
      required: ['slug', 'title'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { root: { type: 'string' }, slug: { type: 'string' }, message: { type: 'string' } },
        required: ['root', 'slug', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      const message = cmdAdd(L, {
        slug: args.slug,
        title: args.title,
        description: args.description,
        status: args.status,
        files: args.files,
        depends_on: args.depends_on,
        blocker_cause: args.blocker_cause,
        language: args.language,
        line: args.line,
        deadline: args.deadline,
        judge: args.judge,
        priority: args.priority,
        urgency: args.urgency,
        importance: args.importance,
        effortHuman: args.effortHuman,
        effortAi: args.effortAi,
        aiDoable: args.aiDoable,
        goals: args.goals,
        repeat: args.repeat,
        sourceSession: sessionIdOf(exec),
      });
      return Promise.resolve({ root: L.root, slug: args.slug, message });
    },
    presentCall: (args) => ({ card: 'generic', title: `Create ${args.slug}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_describe',
    description:
      'Update the one-line description a task shows in the panel and the index. Writes the `description` field of the task file and rewrites that task row in tasks.md; the slug, the state, and depends_on / blocker_cause are left untouched, so the dependency graph keeps working.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string', description: 'Slug of the task to relabel.' },
        description: { type: 'string', description: 'New one-line description shown in the panel and the index.' },
        ...ROOT_PARAM,
      },
      required: ['slug', 'description'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { root: { type: 'string' }, slug: { type: 'string' }, message: { type: 'string' } },
        required: ['root', 'slug', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      const message = cmdDescribe(L, { slug: args.slug, description: args.description });
      return Promise.resolve({ root: L.root, slug: args.slug, message });
    },
    presentCall: (args) => ({ card: 'generic', title: `Describe ${args.slug}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_edit',
    description:
      'Change a task\'s scheduling metadata in place: title / lane (line) / deadline / judge / files / priority override. Pass only the fields you are changing; pass null to clear one. This is the write path for deadlines that move and lanes that get reclassified — never hand-edit `tasks/<slug>.md`. Description stays on todo_describe.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string', description: 'Slug of the task to edit.' },
        title: { type: 'string', description: 'New one-line title.' },
        line: {
          type: ['string', 'null'],
          enum: ['A', 'B', 'C', 'D', null],
          description:
            'Move the task to another lane. A = hard judge, B = main line, C = creative deliverable, D = no judge (capped at 1). null clears it. Leaving D clears a placeholder judge of "none".',
        },
        deadline: {
          type: ['string', 'null'],
          description:
            'Hard due date as YYYY-MM-DD, or null to remove it. This is what drives the countdown board, the calendar and the derived priority — an agent moving a deadline is the single most common ledger fix.',
        },
        judge: { type: ['string', 'null'], description: 'Who scores it (exam rank, recruiter, reader), or null to clear.' },
        urgency: {
          type: ['number', 'null'],
          minimum: 0,
          maximum: 100,
          description: 'Eisenhower urgency, 0–100 (float ok), or null to clear. Places the task on the matrix’s x axis.',
        },
        importance: {
          type: ['number', 'null'],
          minimum: 0,
          maximum: 100,
          description: 'Eisenhower importance, 0–100 (float ok), or null to clear. Places the task on the matrix’s y axis.',
        },
        effortHuman: {
          type: ['number', 'null'],
          exclusiveMinimum: 0,
          maximum: 100000,
          description: 'Focus hours a person needs, or null to clear. Estimate it may be wrong at first — revise it here.',
        },
        effortAi: {
          type: ['number', 'null'],
          exclusiveMinimum: 0,
          maximum: 100000,
          description: 'Focus hours an agent needs alone, or null to clear. Ignored when aiDoable is false.',
        },
        aiDoable: {
          type: ['boolean', 'null'],
          description: 'Whether an agent can do the task at all, or null to clear (defaults to true).',
        },
        matrixHidden: {
          type: ['boolean', 'null'],
          description: 'Keep this task off the Eisenhower matrix without leaving the ledger (true hides it), or null to clear.',
        },
        repeat: {
          type: ['string', 'null'],
          enum: ['none', 'daily', 'weekly', 'monthly', null],
          description: 'Repeat rule: daily / weekly / monthly (the next instance is created when this one is completed), or null/"none" to clear.',
        },
        goals: {
          type: ['array', 'null'],
          items: { type: 'string' },
          description: 'Replace the task’s goal links (ids from profile.md), or null to clear them.',
        },
        files: {
          type: 'array',
          items: { type: 'string' },
          description: 'Replace the related-file list. Pass [] or null to clear it.',
        },
        priority: {
          type: ['string', 'null'],
          description:
            'A human priority override: P0 / P1 / P2 / P3 / P4, or "derived" (or null) to drop the override and go back to the deadline-computed ladder. Use this only when the owner said so, not to make a task look urgent.',
        },
        milestones: {
          type: 'array',
          description:
            'Replace the task’s milestone list — the nodes of a long task (weekly lab reports, a mock-exam series). Each entry is {date: YYYY-MM-DD, title, done?}. Ticking one is a done:true entry and does not change the task status.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['date', 'title'],
            properties: {
              date: { type: 'string', description: 'Milestone day, YYYY-MM-DD.' },
              title: { type: 'string', description: 'One line naming the node.' },
              done: { type: 'boolean', description: 'Whether this node is already done (default false).' },
            },
          },
        },
        ...ROOT_PARAM,
      },
      required: ['slug'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { root: { type: 'string' }, slug: { type: 'string' }, message: { type: 'string' } },
        required: ['root', 'slug', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      let message = cmdEdit(L, {
        slug: args.slug,
        title: args.title,
        line: args.line,
        deadline: args.deadline,
        judge: args.judge,
        files: args.files,
        priority: args.priority,
        urgency: args.urgency,
        importance: args.importance,
        effortHuman: args.effortHuman,
        effortAi: args.effortAi,
        aiDoable: args.aiDoable,
        goals: args.goals,
        matrixHidden: args.matrixHidden,
        repeat: args.repeat,
      });
      if (args.milestones !== undefined) {
        message = `${message}; ${cmdSetMilestones(L, { slug: args.slug, milestones: args.milestones })}`;
      }
      return Promise.resolve({ root: L.root, slug: args.slug, message });
    },
    presentCall: (args) => ({ card: 'generic', title: `Edit ${args.slug}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_status',
    description: 'Change a task state (todo / doing / blocked / review); syncs the detail frontmatter, the index and the queue. Moving a task to review should carry review_request: what the owner has to accept and how to check it — the panel shows that text next to the accept button.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string' },
        state: { type: 'string', enum: [...STATES] },
        review_request: {
          type: 'string',
          description:
            'What the owner must accept, in plain words: the deliverable, where it is, and how to verify it. Written into the task\'s review section and shown beside the accept action. Pass it whenever state is review.',
        },
        ...ROOT_PARAM,
      },
      required: ['slug', 'state'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { slug: { type: 'string' }, state: { type: 'string' }, message: { type: 'string' } },
        required: ['slug', 'state', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      return Promise.resolve({ slug: args.slug, state: args.state, message: cmdStatus(L, { slug: args.slug, state: args.state, reviewRequest: args.review_request }) });
    },
    presentCall: (args) => ({ card: 'generic', title: `${args.slug} → ${args.state}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_complete',
    description:
      'Close a task: move it to archived/ with a delivery record. REFUSES unless the owner confirmed closure in this conversation — an agent cannot finish its own work; move the task to review instead and ask. Requires evidence (acceptance proof) and signoff (the owner confirming closure in their own words); both are mandatory.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string' },
        evidence: { type: 'string', description: 'Acceptance evidence, e.g. "node story.js check: 0 errors".' },
        signoff: { type: 'string', description: 'The owner closure confirmation in their own words, e.g. "ok, ship it".' },
        files: { type: 'array', items: { type: 'string' }, description: 'Deliverable paths.' },
        legacy: { type: 'string', description: 'Open items left behind; defaults to "none".' },
        ...ROOT_PARAM,
      },
      required: ['slug', 'evidence', 'signoff'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { slug: { type: 'string' }, message: { type: 'string' } },
        required: ['slug', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      return Promise.resolve({ slug: args.slug, message: cmdComplete(L, args) });
    },
    presentCall: (args) => ({ card: 'generic', title: `Close ${args.slug}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_archive',
    description: 'Drop a task: same evidence and signoff as todo_complete, plus reason (why it is dropped); moves it to archived/.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string' },
        evidence: { type: 'string' },
        signoff: { type: 'string' },
        reason: { type: 'string' },
        files: { type: 'array', items: { type: 'string' } },
        ...ROOT_PARAM,
      },
      required: ['slug', 'evidence', 'signoff', 'reason'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { slug: { type: 'string' }, message: { type: 'string' } },
        required: ['slug', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      return Promise.resolve({ slug: args.slug, message: cmdArchive(L, args) });
    },
    presentCall: (args) => ({ card: 'generic', title: `Archive ${args.slug}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_remove',
    description:
      'Delete one task entry outright: removes it from the queue and the tasks.md index and deletes its detail file, whether the entry is still active or already archived. Requires reason; nothing is kept, so use todo_complete or todo_archive when the work needs a record.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string' },
        reason: { type: 'string', description: 'Why the entry is deleted; written to the ledger log.' },
        ...ROOT_PARAM,
      },
      required: ['slug', 'reason'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { slug: { type: 'string' }, message: { type: 'string' } },
        required: ['slug', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      return Promise.resolve({ slug: args.slug, message: cmdRemove(L, args) });
    },
    presentCall: (args) => ({ card: 'generic', title: `Remove ${args.slug}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_material',
    description:
      'Add, list, or remove dated material references shown below the calendar. A material points to a ledger-relative file or an HTTP/HTTPS link; its date defaults to today and is independent of task deadlines. Optionally associate a task slug. The current DSH session is captured automatically as the source conversation when available.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['add', 'list', 'remove'] },
        date: { type: 'string', description: 'Material day as YYYY-MM-DD. Add defaults to today; list without a date returns all days; remove requires it.' },
        title: { type: 'string', description: 'Display title; required for add.' },
        target: { type: 'string', description: 'Ledger-relative path or HTTP/HTTPS URL; required for add. The target is referenced, never copied.' },
        note: { type: 'string', description: 'Optional one-line explanation.' },
        slug: { type: 'string', description: 'Optional existing task slug associated with this material.' },
        id: { type: 'string', description: 'Daily material id such as M1; required for remove.' },
        sourceSession: { type: 'string', description: 'Optional explicit source DSH session id. Normally omitted so the current session is captured automatically.' },
        ...ROOT_PARAM,
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          root: { type: 'string' },
          action: { type: 'string' },
          entries: { type: 'array', items: { type: 'object' } },
          message: { type: 'string' },
        },
        required: ['root', 'action', 'entries', 'message'],
      },
      render: (_a, v) => text(`${v.message}${v.entries.length ? `\n${JSON.stringify(v.entries, null, 2)}` : ''}`),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      let entries;
      let message;
      if (args.action === 'add') {
        const entry = addMaterial(L, { ...args, sourceSession: args.sourceSession || sessionIdOf(exec) });
        entries = [entry];
        message = `added ${entry.date} ${entry.id} → ${L.dir}/materials/${entry.date}.md`;
      } else if (args.action === 'remove') {
        const entry = removeMaterial(L, args);
        entries = [entry];
        message = `removed ${entry.date} ${entry.id}`;
      } else {
        entries = args.date ? readMaterialDay(L, args.date) : readMaterials(L);
        message = entries.length ? `${entries.length} material reference(s)` : '(no materials)';
      }
      return Promise.resolve({ root: L.root, action: args.action, entries, message });
    },
    presentCall: (args) => ({ card: 'generic', title: `${args.action} dated material`, kind: args.action === 'list' ? 'read' : 'other' }),
  });

  register(ctx, {
    name: 'todo_profile',
    description:
      'Read or update the ledger’s user profile (`profile.md`): a short About, the weighted Goals table that judges importance, a Creed of principles, and the behaviour switches (whether the lanes prompt section is injected, whether the per-turn snapshot and its deadline alarm are included, and the snapshot character cap). Importance is judged only against Goals, so keep that table small and honest. Omit every field to read. Passing `goals`, `creed`, `about`, `scoring` or `behavior` replaces only that section. Tasks link to goals through `todo_add` / `todo_edit` `goals`.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        about: { type: 'string', description: 'Replace the About section: who the owner is, in a few lines.' },
        creed: {
          type: 'array',
          maxItems: 20,
          items: { type: 'string' },
          description: 'Replace the Creed list: principles that should shape how the agent talks and what it recommends.',
        },
        scoring: {
          type: 'object',
          additionalProperties: false,
          description: 'Optional scoring policy. Omit to keep the current values; all keys are optional numbers.',
          properties: {
            goalFactor: { type: 'number', minimum: 0, maximum: 1, description: 'Weight multiplier on the linked goal (default 0.85).' },
            leverageMax: { type: 'number', minimum: 0, maximum: 100, description: 'Max points added for dependent tasks (default 15).' },
            unlinked: { type: 'number', minimum: 0, maximum: 100, description: 'Importance given to a task with no goal link (default 20).' },
            urgentAt: { type: 'number', minimum: 0, maximum: 100, description: 'Urgency split between the urgent and non-urgent halves (default 50).' },
            importantAt: { type: 'number', minimum: 0, maximum: 100, description: 'Importance split between the important and non-important halves (default 50).' },
            focusHoursPerDay: { type: 'number', minimum: 1, maximum: 24, description: 'Usable focus hours per day for the urgency curve (default 8).' },
            urgencyA: { type: 'number', minimum: 0, maximum: 10, description: 'Urgency sharpness coefficient (default 2.2).' },
            urgencyB: { type: 'number', minimum: 0, maximum: 10, description: 'Human/AI blend coefficient (default 1.6).' },
            urgencyC: { type: 'number', minimum: -10, maximum: 10, description: 'Urgency offset coefficient (default 0.6).' },
          },
        },
        goals: {
          type: 'array',
          maxItems: 20,
          description: 'Replace the goal table; omit to keep it.',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              id: { type: 'string', description: 'Kebab-case id used by tasks, e.g. g-career.' },
              title: { type: 'string', description: 'What the goal is, in the owner’s words.' },
              weight: { type: 'number', minimum: 0, maximum: 100, description: 'How much this goal matters to the owner, 0–100.' },
              horizon: { type: 'string', description: 'Optional time horizon, e.g. "6 months", "long term".' },
            },
            required: ['id', 'title', 'weight'],
          },
        },
        behavior: {
          type: 'object',
          additionalProperties: false,
          description: 'Optional behaviour switches; omit to keep the current values. They are read on the Host at prompt-assembly time, so a change applies from the next turn.',
          properties: {
            injectPrompt: { type: 'boolean', description: 'Inject the lanes prompt section at all (default true).' },
            includeSnapshot: { type: 'boolean', description: 'Include the per-turn ledger snapshot in that section (default true).' },
            deadlineAlarm: { type: 'boolean', description: 'Include the [Deadline board] deadline alarm inside the snapshot (default true).' },
            alarmDays: { type: 'number', minimum: 0, maximum: 30, description: 'How many days ahead the alarm reaches, 0–30 (default 7).' },
            maxSnapshotChars: { type: 'number', minimum: 200, maximum: 20000, description: 'Snapshot character cap (default 4000).' },
          },
        },
        ...ROOT_PARAM,
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          root: { type: 'string' },
          about: { type: 'string' },
          goals: { type: 'array', items: { type: 'object' } },
          creed: { type: 'array', items: { type: 'string' } },
          scoring: { type: 'object' },
          behavior: { type: 'object' },
          message: { type: 'string' },
        },
        required: ['root', 'goals', 'creed', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      const reading = args.goals === undefined && args.creed === undefined && args.about === undefined && args.scoring === undefined && args.behavior === undefined;
      if (reading) {
        const current = readProfile(L);
        const lines = [];
        if (current.about) lines.push(current.about);
        if (current.goals.length) {
          lines.push(`${current.goals.length} goal(s):`);
          for (const g of current.goals) lines.push(`- ${g.id} [${g.weight}] ${g.title}${g.horizon ? ` (${g.horizon})` : ''}`);
        } else lines.push('(no goals yet — importance falls back to the lane)');
        if (current.creed.length) {
          lines.push('creed:');
          for (const line of current.creed) lines.push(`- ${line}`);
        }
        const b = current.behavior;
        lines.push(`behavior: injectPrompt=${b.injectPrompt} includeSnapshot=${b.includeSnapshot} deadlineAlarm=${b.deadlineAlarm} alarmDays=${b.alarmDays} maxSnapshotChars=${b.maxSnapshotChars}`);
        return Promise.resolve({ root: L.root, ...current, message: lines.join('\n') });
      }
      const next = writeProfile(L, { goals: args.goals, creed: args.creed, about: args.about, scoring: args.scoring, behavior: args.behavior });
      appendLog(L, `todo_profile — profile updated (${next.goals.length} goal(s), ${next.creed.length} creed line(s))`);
      return Promise.resolve({
        root: L.root,
        ...next,
        message: `updated ${L.dir}/profile.md — ${next.goals.length} goal(s), ${next.creed.length} creed line(s)`,
      });
    },
    presentCall: () => ({ card: 'generic', title: 'user profile', kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_schedule',
    description:
      'Read or write the timetable that sits beside the ledger: classes, meetings, exams and other blocks that already own your time. A schedule entry is not a task — it has no status and nothing to accept. Recurring entries repeat every week inside their week range; one-off entries happen once. Use todo_add for anything you must finish.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'remove'] },
        kind: { type: 'string', enum: ['course', 'meeting', 'exam', 'event', 'block'], description: 'Entry kind; required for add.' },
        title: { type: 'string', description: 'What it is called; required for add, also accepted for remove as a lookup key.' },
        when: {
          type: 'string',
          description:
            'Either a weekly slot such as "Mon 08:00-09:40" (use "Mon,Wed 10:00-11:40" for several days) or a one-off such as "2026-12-13 15:00-19:00" / "2026-12-13" for an all-day item.',
        },
        place: { type: 'string', description: 'Room, building, or meeting link.' },
        weeks: { type: 'string', description: 'Weekly entries only: which term weeks it runs, e.g. "1-16", "1,3,5-9", "odd:1-16", "even:1-16". Omit to run every week.' },
        termStart: { type: 'string', description: 'YYYY-MM-DD of week 1. Stored on the schedule file so week ranges resolve.' },
        index: { type: 'number', description: 'For remove: 1-based position from the list output.' },
        from: { type: 'string', description: 'For list: first day of the expansion window (YYYY-MM-DD). Defaults to today.' },
        to: { type: 'string', description: 'For list: last day of the window (YYYY-MM-DD). Defaults to 14 days after from.' },
        ...ROOT_PARAM,
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          root: { type: 'string' },
          action: { type: 'string' },
          entries: { type: 'array', items: { type: 'object' } },
          days: { type: 'array', items: { type: 'object' } },
          message: { type: 'string' },
        },
        required: ['root', 'action', 'entries', 'message'],
      },
      render: (_a, v) => {
        if (v.days?.length) {
          const rows = v.days.flatMap((day) =>
            day.items.map((item) => `- ${day.date} ${item.start ?? 'All day'} ${item.kind} ${item.title}${item.place ? ` @ ${item.place}` : ''}`),
          );
          return text(`${v.message}\n${rows.join('\n')}`);
        }
        return text(`${v.message}${v.entries.length ? `\n${JSON.stringify(v.entries, null, 2)}` : ''}`);
      },
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      if (args.action === 'add') {
        const added = addEntry(L, args);
        return Promise.resolve({ root: L.root, action: 'add', entries: scheduleSummary(L).entries, message: `added ${added}` });
      }
      if (args.action === 'remove') {
        const removed = removeEntry(L, { index: args.index, title: args.title });
        return Promise.resolve({ root: L.root, action: 'remove', entries: scheduleSummary(L).entries, message: `removed ${removed}` });
      }      const summary = scheduleSummary(L);
      const from = args.from || localDay();
      const to = args.to || (() => {
        const [y, m, d] = from.split('-').map(Number);
        const end = new Date(y, m - 1, d + 14);
        return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
      })();
      const expanded = from && to ? occurrences(L, { from, to }) : [];
      const grouped = [...(byDate(expanded).entries() ?? [])].map(([date, items]) => ({ date, items }));
      return Promise.resolve({
        root: L.root,
        action: 'list',
        entries: summary.entries,
        days: grouped,
        message: summary.entries.length
          ? `${summary.entries.length} schedule entr(y/ies), ${expanded.length} occurrence(s) ${from}..${to}`
          : '(no schedule yet — add classes and meetings with action=add)',
      });
    },
    presentCall: (args) => ({ card: 'generic', title: `${args.action} schedule`, kind: args.action === 'list' ? 'read' : 'other' }),
  });

  register(ctx, {
    name: 'todo_note',
    description:
      'Append a timestamped entry (conclusion, finding, pitfall, path) to the ledger context/log.md. Optional slug: also write the entry into that task `## Progress` section. Optional state: advance the state machine in the same call — a note that never changes state is the usual source of ledger drift.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        note: { type: 'string', description: 'One-line record: conclusion and path, no long excerpts.' },
        slug: { type: 'string', description: 'Optional: also append to that task `## Progress` section.' },
        state: {
          type: 'string',
          enum: [...STATES],
          description: 'Optional: also move that task to this state (requires slug).',
        },
        ...ROOT_PARAM,
      },
      required: ['note'],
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
      const L = requireRoot(ctx, exec, args);
      appendLog(L, args.note.trim());
      let intoProgress = false;
      if (args.slug) intoProgress = appendTaskProgress(L, args.slug, args.note);
      let moved = '';
      if (args.state) {
        if (!args.slug) throw new Error('state requires slug in the same call');
        moved = `, state → ${cmdStatus(L, { slug: args.slug, state: args.state })}`;
      }
      return Promise.resolve({
        root: L.root,
        message: `note written to ${L.log}${intoProgress ? `, and appended to ${args.slug} \`## Progress\`` : ''}${moved}`,
      });
    },
    presentCall: (args) => ({ card: 'generic', title: 'Record context', kind: 'other', rawInput: args.note }),
  });

  register(ctx, {
    name: 'todo_alarm',
    description:
      'Silence the deadline alarm. ack: stop the [Deadline board] from listing one slug, or every task currently inside the alarm window with "all", for `days` days (default 1). list: show what is alarming right now and what is already silenced, and until when. Only call ack when the user asked to stop being reminded.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['ack', 'list'], description: 'ack silences, list reports.' },
        slug: { type: 'string', description: 'Task slug, or "all" for every task inside the alarm window. Required for ack.' },
        days: { type: 'number', minimum: 0, maximum: 90, description: 'How long the silence lasts (default 1 day).' },
        ...ROOT_PARAM,
      },
      required: ['action'],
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
      const L = requireRoot(ctx, exec, args);
      let behavior = { ...DEFAULT_BEHAVIOR };
      try {
        behavior = readProfile(L).behavior ?? behavior;
      } catch {
        // a broken profile must not take the tool down
      }
      const alarmDays = Number.isFinite(behavior.alarmDays) ? behavior.alarmDays : DEFAULT_BEHAVIOR.alarmDays;
      if (args.action === 'ack') {
        if (!args.slug) throw new Error('ack requires slug (a task slug, or "all")');
        const result = cmdAlarmAck(L, { slug: args.slug, days: args.days, alarmDays });
        return Promise.resolve({
          root: L.root,
          message: result.acked.length
            ? `alarm silenced until ${result.until} for: ${result.acked.join(', ')}`
            : 'nothing was inside the alarm window, so nothing was silenced',
        });
      }
      const acks = readAlarmAcks(L);
      const candidates = reminderCandidates(activeTasks(L), { alarmDays });
      const live = candidates.filter((candidate) => !alarmAcked(acks, candidate.slug));
      const silenced = candidates.filter((candidate) => alarmAcked(acks, candidate.slug));
      return Promise.resolve({
        root: L.root,
        message:
          `alarming now (${live.length}): ${live.map((c) => `${c.slug} ${c.daysLeft}d`).join(', ') || '—'}\n` +
          `silenced (${silenced.length}): ${silenced.map((c) => `${c.slug} until ${acks[c.slug]}`).join(', ') || '—'}`,
      });
    },
    presentCall: (args) => ({ card: 'generic', title: args.action === 'ack' ? `Silence alarm: ${args.slug ?? ''}` : 'Alarm status', kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_restore',
    description:
      'Undo a closure or a removal: put an archived record or a removed (trashed) entry back on the board. An archived completion returns to review, everything else to todo unless you pass state. This is the recovery path for a mistaken todo_complete / todo_archive / todo_remove, so prefer it over re-creating the task with todo_add.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        slug: { type: 'string' },
        state: { type: 'string', enum: [...STATES], description: 'Optional: the state to restore into. Defaults to review for a completed archive, todo otherwise.' },
        ...ROOT_PARAM,
      },
      required: ['slug'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { slug: { type: 'string' }, message: { type: 'string' } },
        required: ['slug', 'message'],
      },
      render: (_a, v) => text(v.message),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      return Promise.resolve({ slug: args.slug, message: cmdRestore(L, { slug: args.slug, state: args.state }) });
    },
    presentCall: (args) => ({ card: 'generic', title: `Restore ${args.slug}`, kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_checkpoint',
    description:
      'Overwrite the ledger context/now.md: current goal / what is done / next step / key files (or pass summary + next). Call it on phase switches, mid-task, and before/after compaction; it is the note you leave for the next session.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        summary: { type: 'string', description: 'What you are doing now and the conclusions so far (a few sentences).' },
        next: { type: 'string', description: 'What to do next.' },
        files: { type: 'array', items: { type: 'string' }, description: 'Key file paths.' },
        slug: { type: 'string', description: 'Owning task slug (optional).' },
        ...ROOT_PARAM,
      },
      required: ['summary'],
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
      const L = requireRoot(ctx, exec, args);
      ensureLayout(L);
      const lines = ['## Current goal', '', args.summary.trim(), ''];
      if (args.slug) lines.push(`Task: \`${args.slug}\``, '');
      if (args.next) lines.push('## Next step', '', args.next.trim(), '');
      if (args.files?.length) lines.push('## Key files', '', ...args.files.map((f) => `- \`${f}\``), '');
      lines.push(`_Updated ${localStamp()}_`);
      writeNow(L, lines.join('\n'));
      appendLog(L, `checkpoint: ${args.summary.trim().split(/\r?\n/)[0]}`);
      return Promise.resolve({ root: L.root, message: `wrote ${L.now}` });
    },
    presentCall: () => ({ card: 'generic', title: 'Write checkpoint', kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_doctor',
    description: 'Check ledger two-way consistency: index vs disk, queue references, archived delivery records; returns the error list.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: { ...ROOT_PARAM },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          root: { type: 'string' },
          ok: { type: 'boolean' },
          errors: { type: 'array', items: { type: 'string' } },
          warns: { type: 'array', items: { type: 'string' } },
          summary: { type: 'string' },
          routes: { type: 'object', additionalProperties: { type: 'string' } },
        },
        required: ['root', 'ok', 'errors', 'warns', 'summary', 'routes'],
      },
      render: (_a, v) =>
        text(`${v.ok ? '✓' : '✗'} ${v.summary}${v.errors.length ? `\n- ${v.errors.join('\n- ')}` : ''}${v.warns.length ? `\nWARN ${v.warns.join('; ')}` : ''}`),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      const { errors, warns, okLine } = cmdDoctor(L);
      return Promise.resolve({ root: L.root, ok: errors.length === 0, errors, warns, summary: okLine, routes: { ...routeState } });
    },
    presentCall: () => ({ card: 'generic', title: 'todo doctor', kind: 'other' }),
  });

  register(ctx, {
    name: 'todo_snapshot',
    description:
      'Read-only: returns the exact todo snapshot that gets injected into the prompt (accounting staleness, review/blocked, now.md). Call it to check whether the ledger has gone stale.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: { ...ROOT_PARAM },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { root: { type: 'string' }, snapshot: { type: 'string' } },
        required: ['root', 'snapshot'],
      },
      render: (_a, v) => text(v.snapshot),
    },
    execute(args, exec) {
      const L = requireRoot(ctx, exec, args);
      let behavior = { ...DEFAULT_BEHAVIOR };
      try {
        behavior = readProfile(L).behavior ?? { ...DEFAULT_BEHAVIOR };
      } catch {}
      if (behavior.injectPrompt === false) {
        return Promise.resolve({ root: L.root, snapshot: '(prompt injection is off in Settings — nothing is injected)' });
      }
      if (behavior.includeSnapshot === false) {
        return Promise.resolve({ root: L.root, snapshot: '(the ledger snapshot is off in Settings — only the rules section is injected)' });
      }
      const snap = snapshot(L, {
        maxChars: behavior.maxSnapshotChars || config.maxSnapshotChars || DEFAULT_BEHAVIOR.maxSnapshotChars,
        stats: sessionAccounting(exec),
        alarm: behavior.deadlineAlarm !== false,
        alarmDays: behavior.alarmDays ?? DEFAULT_BEHAVIOR.alarmDays,
      });
      return Promise.resolve({ root: L.root, snapshot: snap });
    },
    presentCall: () => ({ card: 'generic', title: 'Show todo snapshot', kind: 'read' }),
  });

  register(ctx, {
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
          enum: ['en', 'zh'],
          description:
            'Template language for new ledger files: en or zh. Defaults to en; pass zh only when the user writes in Chinese. The choice is remembered for this ledger.',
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
      ensureLayout(L, { scaffold: true });
      if (args.language) setLedgerLang(L, args.language);
      appendLog(L, 'todo_init');
      return Promise.resolve({ root: L.root, message: `created ${L.base} (tasks / archived / context)` });
    },
    presentCall: () => ({ card: 'generic', title: 'Initialize todo/', kind: 'other' }),
  });

  register(ctx, {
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
  });
}

export default { name, inject, apply };
