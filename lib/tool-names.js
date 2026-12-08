/**
 * The canonical tool-name sets — one leaf module, no imports.
 *
 * These lists decide two behaviours that are easy to get subtly wrong:
 * the write-class accounting in the per-turn snapshot ("did this turn touch the
 * ledger at all?"), and the "state advanced" note in the turn-end log. Both used
 * to be strings repeated next to the tool definitions, so a rename silently
 * stopped the accounting from firing.
 *
 * `test/tool-names.mjs` asserts every name here is actually registered, which
 * is what makes a rename fail loudly instead of quietly.
 */

/** Tools that write the ledger. Everything else is read-only. */
export const WRITE_TOOLS = [
  'todo_add',
  'todo_archive',
  'todo_checkpoint',
  'todo_complete',
  'todo_describe',
  'todo_edit',
  'todo_init',
  'todo_material',
  'todo_note',
  'todo_profile',
  'todo_remove',
  'todo_schedule',
  'todo_status',
];

/** The subset of `WRITE_TOOLS` that advances a task's state. */
export const STATUS_TOOLS = ['todo_add', 'todo_status', 'todo_complete', 'todo_archive'];

/**
 * The order tools are registered in, which is the order the model reads them in.
 *
 * It is pinned here rather than implied by which file a definition lives in:
 * grouping the tools by domain must not reshuffle the list the model sees on
 * every turn, and a new tool needs a deliberate position instead of landing
 * wherever its module happens to be imported.
 */
export const TOOL_ORDER = [
  'todo_context',
  'todo_list',
  'todo_show',
  'todo_add',
  'todo_describe',
  'todo_edit',
  'todo_status',
  'todo_complete',
  'todo_archive',
  'todo_remove',
  'todo_material',
  'todo_profile',
  'todo_schedule',
  'todo_note',
  'todo_alarm',
  'todo_restore',
  'todo_checkpoint',
  'todo_doctor',
  'todo_snapshot',
  'todo_init',
  'todo_review',
];

/** Sort key for a tool definition; an unknown name sorts last (and fails the test). */
export const toolRank = (name) => {
  const at = TOOL_ORDER.indexOf(name);
  return at < 0 ? TOOL_ORDER.length : at;
};

/** Host tools that also mutate files, so "writes since the last ledger write" counts them. */
export const HOST_WRITE_TOOLS = [
  'write',
  'edit',
  'shell',
  'pwsh',
  'bash',
  'run_code',
  'apply_patch',
];

/** A host write plus a ledger write: everything that changes state on disk. */
export const WRITE_CLASS_TOOLS = new Set([...HOST_WRITE_TOOLS, ...WRITE_TOOLS]);

export const isWriteTool = (name) => WRITE_TOOLS.includes(name);
export const isStatusTool = (name) => STATUS_TOOLS.includes(name);
