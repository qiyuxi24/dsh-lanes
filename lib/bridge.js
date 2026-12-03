import { readProjection } from './projection.js';
import { cmdAccept, layout, localStamp, readTask } from './store.js';
import { readProfile, writeProfile } from './profile.js';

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

export function completeBody(root, payload) {
  try {
    const slug = String(payload?.slug ?? '').trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    const task = readTask(L, slug);
    if (!task) return { ok: false, kind: 'missing', message: `no such task: ${slug}` };
    if (task.meta.status !== 'review') {
      return { ok: false, kind: 'not-review', message: `only a task awaiting review can be accepted (current: ${task.meta.status})` };
    }
    const stamp = localStamp();
    const signoff = typeof payload?.signoff === 'string' && payload.signoff.trim().length > 0
      ? payload.signoff.trim()
      : `accepted from the ledger panel at ${stamp}`;
    const evidence = typeof payload?.evidence === 'string' && payload.evidence.trim().length > 0
      ? payload.evidence.trim()
      : `owner accepted the task from the ledger panel at ${stamp}`;
    const files = Array.isArray(task.meta.files) ? task.meta.files.filter((file) => typeof file === 'string') : [];
    const result = cmdAccept(L, { slug, evidence, signoff, files });
    return { ok: true, kind: 'completed', slug, result };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function profileBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const profile = readProfile(layout(root));
    return { ok: true, kind: 'profile', ...profile };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function saveProfileBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    if (!payload || typeof payload !== 'object') return { ok: false, kind: 'invalid', message: 'empty profile payload' };
    const next = writeProfile(layout(root), { about: payload.about, goals: payload.goals, creed: payload.creed, scoring: payload.scoring });
    return { ok: true, kind: 'saved', ...next };
  } catch (error) {
    return { ok: false, kind: 'invalid', message: String(error?.message ?? error) };
  }
}

export function createProfileHandler({ rootFor } = {}) {
  return (req, res) => {
    const answer = (status, body) => {
      try {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      } catch {}
    };
    const method = String(req?.method ?? 'GET').toUpperCase();
    if (method !== 'POST') {
      const body = profileBody(rootOf(rootFor));
      answer(body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      return;
    }
    try {
      readJsonBody(req, (payload, error) => {
        if (error) {
          answer(400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
          return;
        }
        const body = saveProfileBody(rootOf(rootFor), payload);
        answer(body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      });
    } catch (error) {
      answer(400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

function readJsonBody(req, done) {
  const chunks = [];
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    try {
      const text = Buffer.concat(chunks).toString('utf8');
      done(text.length > 0 ? JSON.parse(text) : {});
    } catch (error) {
      done(undefined, error);
    }
  };
  try {
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', finish);
    req.on('error', (error) => done(undefined, error));
  } catch (error) {
    done(undefined, error);
  }
}

/**
 * `rootFor` is a getter, not a value: the mounted config can change while the
 * server keeps running, and the panel must follow it.
 */
function rootOf(rootFor) {
  try {
    return typeof rootFor === 'function' ? rootFor() : rootFor;
  } catch {
    return undefined;
  }
}

export function createCompleteHandler({ rootFor } = {}) {
  return (req, res) => {
    const answer = (status, body) => {
      try {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      } catch {}
    };
    const reply = (payload, error) => {
      if (error) {
        answer(400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
        return;
      }
      let query = {};
      try {
        const raw = typeof req?.url === 'string' ? req.url : '/';
        query = Object.fromEntries(new URLSearchParams(raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : ''));
      } catch {}
      const merged = { ...query, ...(payload ?? {}) };
      const body = completeBody(rootOf(rootFor), merged);
      answer(body.ok === true ? 200 : body.kind === 'error' ? 500 : 400, body);
    };
    try {
      readJsonBody(req, reply);
    } catch (error) {
      reply(undefined, error);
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
