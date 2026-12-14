/**
 * Reading and recording context: bounded selectors, notes, checkpoints, the
 * deadline alarm, the snapshot, and the doctor check.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of a 1600-line `apply()`. Each factory takes the host bridge helpers
 * it needs (`h`) and returns plain tool definitions; it never resolves a ledger
 * root on its own, so every tool goes through the same `requireRoot`.
 */
import { alarmAcked, cmdAlarmAck, readAlarmAcks } from '../../domain/alarm.js';
import { localStamp } from '../../primitives/dates.js';
import { ensureLayout, writeNow } from '../../state/ledger-state.js';
import { appendLog } from '../../primitives/log.js';
import { cmdDoctor, snapshot } from '../../state/snapshot.js';
import { activeTasks } from '../../primitives/task-io.js';
import { appendTaskProgress, cmdStatus } from '../../state/task-repo.js';
import { STATES } from '../../foundation/ledger-paths.js';
import { DEFAULT_BEHAVIOR } from '../../foundation/defaults.js';
import { readProfile } from '../../domain/profile.js';
import { reminderCandidates } from '../../domain/reminders.js';
import { readContext } from '../context-reader.js';
import { sessionAccounting } from '../../primitives/accounting.js';
import { routeState } from '../../primitives/route-state.js';

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createContextTools(ctx, h) {
  const { requireRoot, sessionCwd, resolveRoot, text, ROOT_PARAM } = h;
  return [
    {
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
    {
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
    },
    {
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
        return Promise.resolve({ root: L.root, ok: errors.length === 0, errors, warns, summary: okLine, routes: routeState() });
      },
      presentCall: () => ({ card: 'generic', title: 'todo doctor', kind: 'other' }),
    },
  ];
}
