/**
 * Reading and recording context: one read umbrella (`todo_context`), notes,
 * checkpoints, and the deadline alarm.
 *
 * `todo_context` is the single read surface: it folds in what used to be
 * `todo_list`, `todo_show`, `todo_snapshot`, `todo_doctor` and `todo_review`
 * behind `action` selectors, so a caller has one obvious read tool instead of
 * six. Bounded selectors keep progressive disclosure intact.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of appending to a 1600-line `apply()`. Each factory takes the host
 * bridge helpers it needs (`h`) and returns plain tool definitions; it never
 * resolves a ledger root on its own, so every tool goes through the same
 * `requireRoot`.
 */
import { alarmAcked, cmdAlarmAck, readAlarmAcks } from '../../domain/alarm.js';
import { localDay, localStamp } from '../../primitives/dates.js';
import { ensureLayout, writeNow } from '../../state/ledger-state.js';
import { appendLog, readLog } from '../../primitives/log.js';
import { cmdDoctor, snapshot } from '../../state/snapshot.js';
import { activeTasks } from '../../primitives/task-io.js';
import { appendTaskProgress, cmdList, cmdShow, cmdStatus } from '../../state/task-repo.js';
import { listArchived } from '../../state/archive.js';
import { STATES } from '../../foundation/ledger-paths.js';
import { DEFAULT_BEHAVIOR } from '../../foundation/defaults.js';
import { readProfile } from '../../domain/profile.js';
import { reminderCandidates } from '../../domain/reminders.js';
import { buildReview } from '../../domain/review.js';
import { readContext } from '../context-reader.js';
import { sessionAccounting } from '../../primitives/accounting.js';
import { routeState } from '../../primitives/route-state.js';

function formatDoctor(value) {
  const lines = [`${value.ok ? '✓' : '✗'} ${value.summary}`];
  if (value.errors.length) lines.push(`- ${value.errors.join('\n- ')}`);
  if (value.warns.length) lines.push(`WARN ${value.warns.join('; ')}`);
  return lines.join('\n');
}

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createContextTools(ctx, h) {
  const { requireRoot, sessionCwd, text, ROOT_PARAM } = h;
  return [
    {
      name: 'todo_context',
      description:
        'Read the ledger through bounded selectors — one read tool for the board and its detail. action=overview (counts and pointers) | list (task rows, optional status filter) | task (one task detail) | logs (log page with a cursor) | log (one entry) | checkpoint (current context) | snapshot (the exact prompt-injection snapshot) | doctor (two-way consistency check) | review (trailing-window stats). Read overview first, then only the selector the next action needs.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['action'],
        properties: {
          action: {
            type: 'string',
            enum: ['overview', 'list', 'task', 'logs', 'log', 'checkpoint', 'snapshot', 'doctor', 'review'],
            description: 'Which read: overview | list | task | logs | log | checkpoint | snapshot | doctor | review.',
          },
          slug: { type: 'string', description: 'Task slug; required for action=task.' },
          status: { type: 'string', enum: [...STATES], description: 'For action=list: show one state only.' },
          ref: { type: 'string', description: 'Log reference for action=log: #N (stable id) or L<n> (position).' },
          limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Entries or rows to return (default 5).' },
          cursor: { type: 'string', description: 'Opaque cursor from a previous logs response to continue paging.' },
          days: { type: 'integer', minimum: 1, maximum: 366, description: 'For action=review: trailing window in days (default 7; 365 for an annual review).' },
          ...ROOT_PARAM,
        },
      },
      output: {
        schema: { type: 'object', additionalProperties: true },
        render: (_a, v) => text(v.text ?? ''),
      },
      execute(args, exec) {
        const cwd = sessionCwd(ctx, exec);
        const L = requireRoot(ctx, exec, args);
        const action = args.action;
        if (action === 'list') {
          const listing = cmdList(L, { status: args.status });
          return Promise.resolve({ root: L.root, action, listing, text: `todo @ ${L.root}\n${listing}` });
        }
        if (action === 'task') {
          if (!args.slug) throw new Error('action=task requires slug');
          const envelope = readContext({ action: 'task', slug: args.slug, cwd, root: L.root });
          const content = cmdShow(L, args.slug);
          return Promise.resolve({ root: L.root, action, slug: args.slug, content, envelope, text: content });
        }
        if (action === 'snapshot') {
          let behavior = { ...DEFAULT_BEHAVIOR };
          try {
            behavior = readProfile(L).behavior ?? { ...DEFAULT_BEHAVIOR };
          } catch {}
          if (behavior.injectPrompt === false) {
            return Promise.resolve({ root: L.root, action, snapshot: '(prompt injection is off in Settings — nothing is injected)', text: '(prompt injection is off)' });
          }
          if (behavior.includeSnapshot === false) {
            return Promise.resolve({ root: L.root, action, snapshot: '(the ledger snapshot is off in Settings — only the rules section is injected)', text: '(snapshot off)' });
          }
          const snap = snapshot(L, {
            maxChars: behavior.maxSnapshotChars || DEFAULT_BEHAVIOR.maxSnapshotChars,
            stats: sessionAccounting(exec),
            alarm: behavior.deadlineAlarm !== false,
            alarmDays: behavior.alarmDays ?? DEFAULT_BEHAVIOR.alarmDays,
          });
          return Promise.resolve({ root: L.root, action, snapshot: snap, text: snap });
        }
        if (action === 'doctor') {
          const { errors, warns, okLine } = cmdDoctor(L);
          const value = { root: L.root, action, ok: errors.length === 0, errors, warns, summary: okLine, routes: routeState() };
          return Promise.resolve({ ...value, text: formatDoctor(value) });
        }
        if (action === 'review') {
          const review = buildReview({
            tasks: activeTasks(L),
            archived: listArchived(L),
            log: readLog(L),
            goals: readProfile(L).goals,
            now: localDay(),
            days: args?.days ?? 7,
          });
          return Promise.resolve({ root: L.root, action, review, text: JSON.stringify(review, null, 2) });
        }
        const envelope = readContext({ ...args, cwd, root: L.root });
        return Promise.resolve({ root: L.root, action, envelope, text: JSON.stringify(envelope, null, 2) });
      },
      presentCall: (args) => ({ card: 'generic', title: `Read ledger (${args.action})`, kind: args.action === 'list' || args.action === 'task' ? 'read' : 'other' }),
    },
    {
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
    },
    {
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
    },
    {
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
    },
  ];
}
