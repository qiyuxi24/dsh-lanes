// Resources are pointers, never copies: absolute + relative paths are both
// accepted, duplicates fold to one, and the path list is a read projection of
// the file resources. No content is copied into the ledger.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

import { withLedger } from './_fixture.mjs';
import { cmdAdd, cmdSetResources, cmdStatus } from '../lib/state/task-repo.js';
import { readTask } from '../lib/primitives/task-io.js';
import { taskDetail } from '../lib/state/snapshot.js';

withLedger('resources-paths', (L) => {
  cmdAdd(L, { slug: 'r', title: 'Research' });

  // Relative + absolute file/folder paths, an image, a link and a session id.
  cmdSetResources(L, {
    slug: 'r',
    resources: [
      { kind: 'file', target: 'docs/notes.md' },
      { kind: 'file', target: 'C:/Users/me/Downloads/spec.pdf', title: 'Spec' },
      { kind: 'file', target: 'D:/photos/fig1.png' },
      { kind: 'file', target: 'docs/archive/' },
      { kind: 'link', target: 'https://example.test/a' },
      { kind: 'session', target: 'session-abc', title: 'Planning chat' },
    ],
  });

  const { sections } = taskDetail(L, 'r');
  assert.equal(sections.resources.length, 6, 'all resource kinds round-trip');
  assert.ok(sections.resources.some((r) => r.target === 'C:/Users/me/Downloads/spec.pdf'), 'an absolute path is kept');
  assert.ok(sections.resources.some((r) => r.target === 'docs/archive/'), 'a folder path is kept');
  assert.ok(sections.resources.some((r) => r.kind === 'session'), 'a session reference is kept');
  assert.equal(
    sections.resources.find((r) => r.target === 'C:/Users/me/Downloads/spec.pdf')?.title,
    'Spec',
    'a file title survives the round-trip',
  );

  // A title must not be able to forge a heading in the task file.
  assert.throws(
    () => cmdSetResources(L, { slug: 'r', resources: [{ kind: 'file', target: 'docs/x.md', title: 'line1\n## Goal' }] }),
    /title must be one line/,
    'a newline in a resource title must be refused',
  );

  // Only file resources surface as meta.files; links/sessions do not.
  assert.deepEqual(readTask(L, 'r').meta.files, [
    'docs/notes.md',
    'C:/Users/me/Downloads/spec.pdf',
    'D:/photos/fig1.png',
    'docs/archive/',
  ]);

  // A path that itself contains parentheses keeps its whole target.
  cmdSetResources(L, {
    slug: 'r',
    resources: [
      { kind: 'file', target: 'C:/Program Files (x86)/a.png', title: 'Figure' },
      { kind: 'file', target: 'docs/report (final).pdf' },
    ],
  });
  const paren = taskDetail(L, 'r').sections.resources;
  assert.ok(paren.some((r) => r.target === 'C:/Program Files (x86)/a.png'), 'a parenthesised path keeps its target');
  assert.ok(paren.some((r) => r.target === 'docs/report (final).pdf'), 'a trailing parenthesised name stays whole');

  // Duplicates fold by (kind, normalised target); links fold case-insensitively.
  cmdSetResources(L, {
    slug: 'r',
    resources: [
      { kind: 'file', target: 'docs/notes.md' },
      { kind: 'file', target: 'docs\\notes.md' },
      { kind: 'link', target: 'https://EXAMPLE.test/a' },
      { kind: 'link', target: 'https://example.test/a' },
    ],
  });
  const after = taskDetail(L, 'r').sections.resources;
  assert.equal(after.length, 2, 'duplicates collapse to one file + one link');
  assert.equal(after.filter((r) => r.kind === 'link').length, 1, 'a link dedupes case-insensitively');

  // No resource content is ever copied into the task file.
  const body = readFileSync(readTask(L, 'r').path, 'utf8');
  assert.doesNotMatch(body, /Spec content|fig1 binary/i, 'only pointers are stored');

  // A legacy `## Related files` body list must be retired by cmdSetResources,
  // otherwise readTask lifts it back into meta.files and the next unrelated
  // write resurrects the stale pointers.
  cmdAdd(L, { slug: 'legacy', title: 'Legacy' });
  const legacyPath = readTask(L, 'legacy').path;
  writeFileSync(legacyPath, `${readFileSync(legacyPath, 'utf8')}\n## Related files\n\n- \`old/a.md\`\n`, 'utf8');
  assert.deepEqual(readTask(L, 'legacy').meta.files, ['old/a.md'], 'legacy body files are still read');
  cmdSetResources(L, { slug: 'legacy', resources: [{ kind: 'file', target: 'new/b.md' }] });
  assert.doesNotMatch(readFileSync(legacyPath, 'utf8'), /## Related files/, 'legacy section is retired');
  assert.deepEqual(readTask(L, 'legacy').meta.files, ['new/b.md'], 'stale legacy pointers do not return');
  cmdStatus(L, { slug: 'legacy', state: 'doing' }); // an unrelated later write
  assert.deepEqual(readTask(L, 'legacy').meta.files, ['new/b.md'], 'stale pointers stay gone after a later write');

  console.log('resources-paths: ok');
});
