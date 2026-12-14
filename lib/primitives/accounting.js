/**
 * Tool-call accounting over a session's event stream — the numbers behind the
 * snapshot's "Accounting" line and the turn-end log entry.
 *
 * Moved out of `index.js` so the `todo_snapshot` tool (now in
 * `tools/context.js`) can build the same numbers the prompt section does.
 * Before the move the tool read a helper that only existed inside `apply()`'s
 * closure, which is exactly the kind of hidden coupling a split exposes.
 *
 * Pure: it reads events, never the ledger.
 */
import { WRITE_CLASS_TOOLS, isStatusTool, isWriteTool } from '../foundation/tool-names.js';

/** Walk the event stream once, returning every `tool/call` name in order. */
function toolCalls(session) {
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
  return calls;
}

/**
 * Session-wide accounting: when the last ledger write happened, and how much
 * writing has gone on since. `undefined` when the host exposes no event stream,
 * so the snapshot can omit the block instead of inventing one.
 */
export function sessionAccounting(holder) {
  const calls = toolCalls(holder?.agent?.session);
  if (!calls) return undefined;
  let lastIndex = -1;
  for (let i = 0; i < calls.length; i++) if (isWriteTool(calls[i].name)) lastIndex = i;
  const after = calls.slice(lastIndex + 1);
  return {
    hasTodoWrite: lastIndex >= 0,
    lastTodoName: lastIndex >= 0 ? calls[lastIndex].name : undefined,
    lastTodoTime: lastIndex >= 0 ? calls[lastIndex].time : undefined,
    callsSince: after.length,
    writesSince: after.filter((c) => WRITE_CLASS_TOOLS.has(c.name)).length,
  };
}

/** Per-turn counts, reset at every `turn/start`. */
export function turnAccounting(holder) {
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
    if (isWriteTool(name)) todoWrites += 1;
    if (isStatusTool(name)) statusWrites += 1;
  }
  return { calls, writes, todoWrites, statusWrites };
}
