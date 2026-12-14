import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { withLedger } from './_fixture.mjs';
import { clientLogBody } from '../lib/adapters/routes/panel.js';

withLedger('client-log', (L) => {
  const body = clientLogBody(L.root, { message: 'panel boom', stack: 'at x', url: 'http://x' });
  assert.equal(body.ok, true);
  const text = readFileSync(join(L.root, L.dir, 'context', 'client-log.ndjson'), 'utf8');
  assert.match(text, /panel boom/);
  assert.match(text, /at x/);

  assert.equal(clientLogBody('', { message: 'x' }).kind, 'unbound');
  console.log('client-log: ok');
});
