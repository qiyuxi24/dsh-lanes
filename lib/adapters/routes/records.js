/**
 * Record routes: close, drop, restore, archive, export and back up.
 *
 * One route family. Every handler takes a `rootFor` getter rather than a root,
 * because the mounted config can change while the server keeps running.
 */
import { cmdRestore, listArchived, listTrash, readArchived } from '../../state/archive.js';
import { cmdAccept, cmdAcceptDrop } from '../../state/completion.js';
import { localStamp } from '../../primitives/dates.js';
import { backupLedger, exportBundle } from '../../state/export.js';
import { methodOf, queryOf, readJsonBody, rootOf, sendJson } from '../../primitives/http.js';
import { layout } from '../../foundation/ledger-paths.js';
import { appendLog } from '../../primitives/log.js';
import { validSlug } from '../../foundation/slug.js';
import { taskDetail } from '../../state/snapshot.js';
import { readTask } from '../../primitives/task-io.js';

export function completeBody(root, payload) {
  try {
    const slug = String(payload?.slug ?? '').trim();
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    const task = readTask(L, slug);
    if (!task) return { ok: false, kind: 'missing', message: `no such task: ${slug}` };
    if (task.meta.status !== 'review') {
      return { ok: false, kind: 'not-review', message: `only a task awaiting review can be accepted (current: ${task.meta.status})` };
    }
    // A closure is the owner's own words, so the panel must carry them. Filling
    // these in here would make every archived record read like a signature while
    // being a timestamp the plugin wrote for itself — the exact "blind click" the
    // ledger exists to prevent. Refuse instead, and let the panel ask.
    const signoff = typeof payload?.signoff === 'string' ? payload.signoff.trim() : '';
    const evidence = typeof payload?.evidence === 'string' ? payload.evidence.trim() : '';
    if (!evidence || !signoff) {
      const missing = [!evidence ? 'evidence' : null, !signoff ? 'signoff' : null].filter(Boolean).join(' and ');
      return { ok: false, kind: 'unsigned', message: `accepting a task needs the owner's own words: ${missing} missing` };
    }
    const files = Array.isArray(task.meta.files) ? task.meta.files.filter((file) => typeof file === 'string') : [];
    const result = cmdAccept(L, { slug, evidence, signoff, files });
    // Panel writes never pass through the agent's tools, so they leave their own
    // marked trace: the snapshot reports them as owner actions.
    appendLog(L, `panel: accepted ${slug}`);
    return { ok: true, kind: 'completed', slug, result };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function restoreBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const slug = String(payload?.slug ?? '').trim();
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    const L = layout(root);
    const result = cmdRestore(L, { slug, state: payload?.state });
    appendLog(L, `panel: restored ${slug}`);
    return { ok: true, kind: 'restored', slug, result, task: taskDetail(L, slug) };
  } catch (error) {
    return { ok: false, kind: 'invalid', message: String(error?.message ?? error) };
  }
}

export function dropBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const slug = String(payload?.slug ?? '').trim();
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    const L = layout(root);
    if (!readTask(L, slug)) return { ok: false, kind: 'missing', message: `no such task: ${slug}` };
    const stamp = localStamp();
    const reason = typeof payload?.reason === 'string' && payload.reason.trim() ? payload.reason.trim() : 'dropped from the ledger panel';
    const result = cmdAcceptDrop(L, {
      slug,
      reason,
      evidence: `dropped from the ledger panel at ${stamp}`,
      signoff: `owner dropped it from the ledger panel at ${stamp}`,
    });
    appendLog(L, `panel: dropped ${slug} — ${reason}`);
    return { ok: true, kind: 'dropped', slug, result };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function archiveBody(root, slug) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    if (slug) {
      const record = readArchived(L, slug);
      if (!record) return { ok: false, kind: 'missing', message: `no archived task: ${slug}` };
      return { ok: true, kind: 'archived-task', slug, root: L.root, meta: record.meta, body: record.body };
    }
    return { ok: true, kind: 'archive', root: L.root, items: listArchived(L), trash: listTrash(L) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function exportBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    return { ok: true, ...exportBundle(layout(root)) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function backupBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    return { ok: true, ...backupLedger(layout(root)) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function createCompleteHandler({ rootFor } = {}) {
  return (req, res) => {
    const reply = (payload, error) => {
      if (error) {
        sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
        return;
      }
      const merged = { ...queryOf(req), ...(payload ?? {}) };
      const body = completeBody(rootOf(rootFor), merged);
      sendJson(res, body.ok === true ? 200 : body.kind === 'error' ? 500 : 400, body);
    };
    try {
      readJsonBody(req, reply);
    } catch (error) {
      reply(undefined, error);
    }
  };
}

export function createRestoreHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'POST required' });
      return;
    }
    try {
      readJsonBody(req, (payload, error) => {
        if (error) {
          sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
          return;
        }
        const body = restoreBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function createDropHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'POST required' });
      return;
    }
    try {
      readJsonBody(req, (payload, error) => {
        if (error) {
          sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
          return;
        }
        const body = dropBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function createArchiveHandler({ rootFor } = {}) {
  return (req, res) => {
    const body = archiveBody(rootOf(rootFor), queryOf(req).slug);
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}

export function createExportHandler({ rootFor } = {}) {
  return (req, res) => {
    const body = exportBody(rootOf(rootFor));
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}

export function createBackupHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'POST required' });
      return;
    }
    const body = backupBody(rootOf(rootFor));
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}
