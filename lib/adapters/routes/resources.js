/**
 * Resource routes: probe, preview and open a task's resource pointers.
 *
 * One family, like the other route modules: every handler takes a `rootFor`
 * getter so the mounted config can change while the server runs. All three
 * operate on a target that must belong to a real task's `## Resources`, so the
 * panel can never be talked into touching an arbitrary path.
 */
import { methodOf, queryOf, readJsonBody, rootOf, sendJson } from '../../primitives/http.js';
import { layout } from '../../foundation/ledger-paths.js';
import { validSlug } from '../../foundation/slug.js';
import { taskDetail } from '../../state/snapshot.js';
import { imageMimeOf, imageStream, probeTargets, readPreview, resolveTargetPath } from '../../domain/resource-probe.js';
import { approvedTargetPath, openWithDefaultApp } from '../../domain/resource-open.js';

/** The resources of one task, or null when the task does not exist. */
function taskResources(root, slug) {
  if (typeof root !== 'string' || !root.trim()) return { error: 'unbound' };
  if (!validSlug(slug)) return { error: 'invalid' };
  try {
    const detail = taskDetail(layout(root), slug);
    return { resources: Array.isArray(detail?.sections?.resources) ? detail.sections.resources : [] };
  } catch {
    return { error: 'missing' };
  }
}

export function probeBody(root, payload) {
  const slug = String(payload?.slug ?? '').trim();
  const found = taskResources(root, slug);
  if (found.error) return { ok: false, kind: found.error };
  // Only the task's own path resources are probed; links/sessions are not paths.
  const targets = found.resources.filter((item) => item.kind === 'file').map((item) => item.target);
  return probeTargets(root, targets);
}

export function previewBody(root, params) {
  const slug = String(params?.slug ?? '').trim();
  const target = String(params?.target ?? '').trim();
  if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
  if (!validSlug(slug)) return { ok: false, kind: 'invalid' };
  const found = taskResources(root, slug);
  if (found.error) return { ok: false, kind: found.error };
  const allowed = found.resources.some((item) => item.kind !== 'link' && item.kind !== 'session'
    && String(item.target ?? '').trim().replace(/\\/g, '/') === target.replace(/\\/g, '/'));
  if (!allowed) return { ok: false, kind: 'not-a-resource' };
  return readPreview(root, target);
}

export function openBody(root, payload) {
  const slug = String(payload?.slug ?? '').trim();
  const target = String(payload?.target ?? '').trim();
  const found = taskResources(root, slug);
  if (found.error) return { ok: false, kind: found.error };
  const path = approvedTargetPath(found.resources, target, (value) => resolveTargetPath(root, value));
  if (!path) return { ok: false, kind: 'not-openable', message: 'the path is not a registered resource or does not exist' };
  return openWithDefaultApp(path, { platform: payload?.platform === 'darwin' || payload?.platform === 'linux' ? payload.platform : undefined });
}

export function createProbeHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'POST required' });
      return;
    }
    readJsonBody(req, (payload, error) => {
      if (error) {
        sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
        return;
      }
      const body = probeBody(rootOf(rootFor), payload);
      sendJson(res, body.ok ? 200 : body.kind === 'unbound' ? 400 : 404, body);
    });
  };
}

export function createOpenHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'POST required' });
      return;
    }
    readJsonBody(req, (payload, error) => {
      if (error) {
        sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
        return;
      }
      const body = openBody(rootOf(rootFor), payload);
      sendJson(res, body.ok ? 200 : body.kind === 'unbound' ? 400 : 404, body);
    });
  };
}

/**
 * Preview runs on GET so an <img> can point at it directly. Images stream their
 * bytes with the right content type; text comes back as JSON.
 */
export function createPreviewHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'GET') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'GET required' });
      return;
    }
    const body = previewBody(rootOf(rootFor), queryOf(req));
    if (body.ok && body.kind === 'image') {
      const mime = imageMimeOf(body.probe.path);
      if (!mime) {
        sendJson(res, 415, { ok: false, kind: 'unsupported' });
        return;
      }
      try {
        res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-cache' });
        const stream = imageStream(body.probe.path);
        stream.on('error', () => {
          try {
            res.destroy();
          } catch {
            // already gone
          }
        });
        stream.pipe(res);
      } catch (error) {
        sendJson(res, 500, { ok: false, kind: 'unreadable', message: String(error?.message ?? error) });
      }
      return;
    }
    sendJson(res, body.ok ? 200 : 404, body);
  };
}
