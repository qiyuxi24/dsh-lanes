/**
 * The HTTP plumbing the panel routes share — reading a request, writing a JSON
 * answer, and resolving the ledger root lazily.
 *
 * These five helpers were defined in the middle of `bridge.js`, so every route
 * lived in one 600-line file because the helpers were file-private. They touch
 * nothing but `req`/`res`, which makes them the one part of the panel layer that
 * is not domain logic at all: pull them out and a route file can be read as a
 * list of routes.
 */

/** The request method, upper-cased; a request without one is a GET. */
export function methodOf(req) {
  return String(req?.method ?? 'GET').toUpperCase();
}

/** The query string as a plain object; junk returns `{}` rather than throwing. */
export function queryOf(req) {
  try {
    const raw = typeof req?.url === 'string' ? req.url : '/';
    return Object.fromEntries(new URLSearchParams(raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : ''));
  } catch {
    return {};
  }
}

/** Write one JSON body. A response that already closed is not an error. */
export function sendJson(res, status, body) {
  try {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  } catch {
    // the response already closed
  }
}

/**
 * Collect and parse a JSON request body. `done(payload)` on success,
 * `done(undefined, error)` on a parse failure — an empty body is `{}`, not an
 * error, because several routes are legitimately bodyless.
 */
export function readJsonBody(req, done) {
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
 * server keeps running, and the panel must follow it. A throwing getter reads
 * as "no ledger" instead of taking the route down.
 */
export function rootOf(rootFor) {
  try {
    return typeof rootFor === 'function' ? rootFor() : rootFor;
  } catch {
    return undefined;
  }
}
