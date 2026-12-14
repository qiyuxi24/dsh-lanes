/**
 * Profile routes: the owner profile, its goals and its scoring coefficients.
 *
 * One route family. Every handler takes a `rootFor` getter rather than a root,
 * because the mounted config can change while the server keeps running.
 */
import { readJsonBody, rootOf } from '../../primitives/http.js';
import { layout } from '../../foundation/ledger-paths.js';
import { BEHAVIOR_RANGES, DEFAULT_BEHAVIOR, DEFAULT_SCORING, SCORING_RANGES } from '../../foundation/defaults.js';
import { readProfile, writeProfile } from '../../domain/profile.js';

export function profileBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const profile = readProfile(layout(root));
    // `root` and `defaults` let the panel — and the same page inside DSH's own
    // Settings dialog — show where the ledger lives and offer a reset without
    // duplicating the coefficient table in the browser. The ranges travel with
    // the defaults so an input's min/max cannot drift from the validator.
    return {
      ok: true,
      kind: 'profile',
      root: layout(root).root,
      ...profile,
      defaults: {
        scoring: { ...DEFAULT_SCORING },
        behavior: { ...DEFAULT_BEHAVIOR },
        scoringRanges: { ...SCORING_RANGES },
        behaviorRanges: { ...BEHAVIOR_RANGES },
      },
    };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function saveProfileBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    if (!payload || typeof payload !== 'object') return { ok: false, kind: 'invalid', message: 'empty profile payload' };
    const next = writeProfile(layout(root), { about: payload.about, goals: payload.goals, creed: payload.creed, scoring: payload.scoring, behavior: payload.behavior, colors: payload.colors });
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
