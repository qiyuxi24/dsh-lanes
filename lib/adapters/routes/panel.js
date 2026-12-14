/**
 * Panel routes: the projection, first-run init, templates, search and the calendar feed.
 *
 * One route family. Every handler takes a `rootFor` getter rather than a root,
 * because the mounted config can change while the server keeps running.
 */
import { methodOf, queryOf, readJsonBody, rootOf, sendJson } from '../../primitives/http.js';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildIcs } from '../../domain/ics.js';
import { setLedgerLang } from '../../primitives/language.js';
import { layout } from '../../foundation/ledger-paths.js';
import { ensureLayout } from '../../state/ledger-state.js';
import { appendLog } from '../../primitives/log.js';
import { readProjection } from '../../state/projection.js';
import { searchLedger } from '../../domain/search.js';
import { listTemplates } from '../../domain/templates.js';

/**
 * The panel reads the same global ledger the tools write to. There is no
 * per-session root any more: one ledger per machine, live in every window.
 */
export function projectionBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { kind: 'unbound' };
    return readProjection(root);
  } catch (error) {
    return { kind: 'error', message: String(error?.message ?? error) };
  }
}

/**
 * Scaffold the ledger from the panel's first-run button. Same action the
 * `todo_init` tool takes, but reachable without a conversation: a brand-new
 * user who opens the sidebar on an empty machine gets a working ledger.
 */
export function initBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    ensureLayout(L, { scaffold: true });
    const language = payload?.language === 'zh' ? 'zh' : payload?.language === 'en' ? 'en' : undefined;
    if (language) setLedgerLang(L, language);
    appendLog(L, 'todo_init from panel');
    return { ok: true, kind: 'created', root: L.root };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function templatesBody(params) {
  try {
    const lang = String(params?.lang ?? params?.language ?? 'en');
    return { ok: true, kind: 'templates', templates: listTemplates(lang) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function searchBody(root, params) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const scopeRaw = String(params?.scope ?? 'all').toLowerCase();
    const scope = ['all', 'active', 'archived'].includes(scopeRaw) ? scopeRaw : 'all';
    const limit = params?.limit === undefined ? undefined : Number(params.limit);
    return { ok: true, ...searchLedger(root, { query: params?.q ?? params?.query, scope, limit }) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

/**
 * Client-side crash log: the browser posts a window error / unhandled rejection
 * or a panel render error here, and it is appended to
 * `_todo/context/client-log.ndjson` so a blank panel leaves a trace we can read.
 */
export function clientLogBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    const dir = L.context;
    mkdirSync(dir, { recursive: true });
    const line = JSON.stringify({
      at: new Date().toISOString(),
      message: String(payload?.message ?? '').slice(0, 4000),
      stack: String(payload?.stack ?? '').slice(0, 8000),
      url: String(payload?.url ?? '').slice(0, 1000),
    });
    appendFileSync(join(dir, 'client-log.ndjson'), `${line}\n`);
    return { ok: true, kind: 'logged' };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function createClientLogHandler({ rootFor } = {}) {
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
        const body = clientLogBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'unbound' ? 400 : 500, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function createProjectionHandler({ rootFor } = {}) {
  return (req, res) => {
    let body;
    try {
      body = projectionBody(rootOf(rootFor));
    } catch (error) {
      body = { kind: 'error', message: String(error?.message ?? error) };
    }
    try {
      res.writeHead(body.kind === 'error' ? 500 : 200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    } catch {
      return;
    }
  };
}

export function createInitHandler({ rootFor } = {}) {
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
        const body = initBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'unbound' ? 400 : 500, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function createTemplatesHandler() {
  return (req, res) => {
    const body = templatesBody(queryOf(req));
    sendJson(res, body.ok ? 200 : 400, body);
  };
}

export function createSearchHandler({ rootFor } = {}) {
  return (req, res) => {
    const body = searchBody(rootOf(rootFor), queryOf(req));
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}

/**
 * A subscribable calendar feed. Served as `text/calendar` so a phone can add
 * `/lanes/ics` as a subscription URL; nothing is written to the ledger.
 */
export function createIcsHandler({ rootFor } = {}) {
  return (req, res) => {
    try {
      const root = rootOf(rootFor);
      if (typeof root !== 'string' || !root.trim()) {
        res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('no ledger');
        return;
      }
      const text = buildIcs(layout(root));
      res.writeHead(200, {
        'content-type': 'text/calendar; charset=utf-8',
        'content-disposition': 'inline; filename="dsh-lanes.ics"',
      });
      res.end(text);
    } catch (error) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(String(error?.message ?? error));
    }
  };
}
