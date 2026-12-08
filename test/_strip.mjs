/**
 * Strip comments, string literals and regex literals from JavaScript source,
 * keeping the text length and every newline so offsets still line up with the
 * original.
 *
 * Why this exists: a naive identifier scan over `client.js` reports references
 * that are only prose. "the way Google Calendar and Outlook switch density"
 * inside a comment is not a reference to the `Calendar` component, and an
 * apostrophe in `"don't"` would otherwise swallow the rest of a line.
 * `${...}` inside a template literal is real code and is preserved.
 *
 * Regex literals matter more than they look: `/[\`*[\]]/g` contains a backtick,
 * so a scanner that does not understand regex would read it as the start of a
 * template literal and blank everything up to the next backtick — a whole file
 * silently disappears, and every import in it looks unused.
 *
 * Shared by `test/client-sections.mjs` and `test/dead-code.mjs`.
 */

/** Does a `/` at this position start a regex literal rather than a division? */
function regexCanStartAfter(source, index) {
  // Walk back over whitespace to the last significant character.
  let i = index - 1;
  while (i >= 0 && /\s/.test(source[i])) i -= 1;
  if (i < 0) return true; // start of file

  const ch = source[i];
  if ('(,=:[!&|?{};+-*%~^<>'.includes(ch)) return true;

  // A keyword can end an expression (`return /re/`, `typeof /re/`).
  if (/[A-Za-z_$]/.test(ch)) {
    let j = i;
    while (j >= 0 && /[A-Za-z0-9_$]/.test(source[j])) j -= 1;
    const word = source.slice(j + 1, i + 1);
    return ['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'case', 'do', 'else', 'yield', 'await'].includes(word);
  }
  return false;
}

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

    // Regex literal — must be tested BEFORE the `/` is emitted as division.
    if (c === '/' && regexCanStartAfter(text, i)) {
      let inClass = false;
      out += ' ';
      i += 1;
      while (i < n) {
        const ch = text[i];
        if (ch === '\\') {
          out += '  ';
          i += 2;
          continue;
        }
        if (ch === '\n') break; // a regex cannot span lines; bail out safely
        if (ch === '[') inClass = true;
        else if (ch === ']') inClass = false;
        else if (ch === '/' && !inClass) {
          out += ' ';
          i += 1;
          break;
        }
        out += ' ';
        i += 1;
      }
      // Flags.
      while (i < n && /[a-z]/.test(text[i])) {
        out += ' ';
        i += 1;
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
