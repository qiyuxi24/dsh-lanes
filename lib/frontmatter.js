/**
 * Frontmatter serialization — pure text in, pure text out, **no `node:fs` and no
 * ledger state**. This is the L1 primitive layer that owns the exact on-disk
 * shape of a task header, so a bug here (the 0.7.3 escaping bug lived here) is
 * fixed in one place instead of being re-derived by every caller.
 */

/**
 * Decode one frontmatter value that `renderFrontmatter` wrote with
 * `JSON.stringify`. Values are always stored as JSON, so a quote or a Windows
 * backslash must be unescaped on the way back in — stripping the outer quotes
 * alone would leave `\"` behind and every later write would double it.
 * A legacy hand-written value (single-quoted or bare) still falls back to the
 * old quote-strip so an old ledger keeps opening.
 */
function decodeScalar(raw) {
  const value = raw.trim();
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // fall through to the legacy strip below
    }
  }
  return value.replace(/^["']|["']$/g, '');
}

/** Decode a `[...]` array field; prefer a real JSON parse so an element with a comma survives. */
function decodeArray(raw) {
  const value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map((item) => String(item));
    } catch {
      // not JSON — fall through to the legacy comma split
    }
    return value.slice(1, -1).split(',').map((item) => item.trim()).filter(Boolean).map((item) => item.replace(/^["']|["']$/g, ''));
  }
  return [];
}

export function readFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const meta = {};
  let body = text;
  if (m) {
    body = text.slice(m[0].length);
    for (const line of m[1].split(/\r?\n/)) {
      const kv = line.match(/^([a-z_-]+):\s*(.*)$/i);
      if (!kv) continue;
      const raw = kv[2].trim();
      meta[kv[1]] = raw.startsWith('[') && raw.endsWith(']') ? decodeArray(raw) : decodeScalar(raw);
    }
  }
  return { meta, body };
}

/** Collapse any newline run to a single space so a value can sit on one index/queue line. */
export function oneLine(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Canonical frontmatter key order. Everything that writes a task file goes
 * through this, so an edit never reshuffles a file's header just because the
 * mutated key happened to be assigned later.
 */
export const META_ORDER = [
  'slug',
  'title',
  'description',
  'status',
  'line',
  'deadline',
  'repeat',
  'judge',
  'kind',
  'parent',
  'urgency',
  'importance',
  'effortHuman',
  'effortAi',
  'aiDoable',
  'goals',
  'matrixHidden',
  'files',
  'priority',
  'prioritySource',
  'sourceSession',
  'updated',
  'depends_on',
  'blocker_cause',
];

/**
 * The keys an edit may change, derived from the canonical order rather than
 * listed again. `slug` is the identity, `status` goes through `todo_status`,
 * `updated` / `prioritySource` / `sourceSession` are bookkeeping, and
 * `depends_on` / `blocker_cause` have their own commands — none of them belong
 * to a metadata patch. The panel route, the tool schema and `cmdEdit` all read
 * this list, so a new field reaches them by being added to `META_ORDER` once.
 */
const NON_WRITABLE_META = new Set(['slug', 'status', 'updated', 'prioritySource', 'sourceSession', 'depends_on', 'blocker_cause']);
export const WRITABLE_META = Object.freeze(META_ORDER.filter((key) => !NON_WRITABLE_META.has(key)));

function orderMeta(meta) {
  const out = {};
  const put = (key, value) => {
    if (value === undefined || value === null || value === '') return;
    out[key] = value;
  };
  for (const key of META_ORDER) put(key, meta[key]);
  for (const [key, value] of Object.entries(meta)) {
    if (Object.prototype.hasOwnProperty.call(out, key)) continue;
    put(key, value);
  }
  return out;
}

export function renderFrontmatter(meta) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(orderMeta(meta))) {
    if (Array.isArray(v)) lines.push(`${k}: [${v.map((x) => JSON.stringify(x)).join(', ')}]`);
    else lines.push(`${k}: ${JSON.stringify(String(v ?? ''))}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}
