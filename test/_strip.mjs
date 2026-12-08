/**
 * Strip comments and string/template literals from JavaScript source, keeping
 * the text length and every newline so offsets still line up with the original.
 *
 * Why this exists: a naive identifier scan over `client.js` reports references
 * that are only prose. "the way Google Calendar and Outlook switch density"
 * inside a comment is not a reference to the `Calendar` component, and an
 * apostrophe in `"don't"` would otherwise swallow the rest of a line.
 * `${...}` inside a template literal is real code and is preserved.
 *
 * Shared by `test/client-sections.mjs` and the one-off analysis scripts, so
 * there is a single copy of this fiddly lexer.
 */
export function stripNoise(text) {
  let out = '';
  let i = 0;
  const n = text.length;

  while (i < n) {
    const c = text[i];
    const next = text[i + 1];

    // Line comment.
    if (c === '/' && next === '/') {
      while (i < n && text[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }

    // Block comment.
    if (c === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(text[i] === '*' && text[i + 1] === '/')) {
        out += text[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }

    // Single- or double-quoted string.
    if (c === "'" || c === '"') {
      const quote = c;
      out += ' ';
      i += 1;
      while (i < n) {
        if (text[i] === '\\') {
          out += '  ';
          i += 2;
          continue;
        }
        if (text[i] === quote) {
          out += ' ';
          i += 1;
          break;
        }
        out += text[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      continue;
    }

    // Template literal: drop the literal text, keep `${...}` as code.
    if (c === '`') {
      out += ' ';
      i += 1;
      while (i < n) {
        if (text[i] === '\\') {
          out += '  ';
          i += 2;
          continue;
        }
        if (text[i] === '`') {
          out += ' ';
          i += 1;
          break;
        }
        if (text[i] === '$' && text[i + 1] === '{') {
          out += '  ';
          i += 2;
          let depth = 1;
          while (i < n && depth > 0) {
            const ch = text[i];
            if (ch === '{') depth += 1;
            if (ch === '}') depth -= 1;
            if (depth === 0) {
              out += ' ';
              i += 1;
              break;
            }
            out += ch;
            i += 1;
          }
          continue;
        }
        out += text[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      continue;
    }

    out += c;
    i += 1;
  }

  return out;
}
