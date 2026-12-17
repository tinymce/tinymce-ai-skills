/**
 * The public API surface of TinyMCE, read from the `tinymce.d.ts` that the `tinymce` npm package
 * ships. Used by verify-catalogue.mjs to write and check `apiSurface` in catalogue.json, which the
 * validator uses to report members that do not exist (an agent's `editor.editorManager.documentBaseURI`).
 *
 * Only the types reachable from the two objects application code holds are kept: the `tinymce`
 * global (`TinyMCE`) and an editor (`Editor`). Each type is one string of members: `name:Type`
 * where a chain continues into a declared type, a bare `name` where it cannot be followed (a
 * primitive, a function, a record, an array). The validator stops there, so it never judges what
 * it cannot see.
 *
 *   import { apiSurface } from './api-surface.mjs';
 *   const surface = apiSurface(readFileSync('node_modules/tinymce/tinymce.d.ts', 'utf8'));
 */

const IDENT = /^[A-Za-z_$][\w$]*/;

/** Split a declaration body into member texts at top-level `;` and newlines. */
const splitMembers = (body) => {
  const out = [];
  let depth = 0, cur = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if ('{([<'.includes(ch)) depth++;
    else if ('})]'.includes(ch) || (ch === '>' && body[i - 1] !== '=')) depth--;   // `=>` is not a bracket
    if (depth === 0 && (ch === ';' || ch === '\n')) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};

/** The body of the `{` at `open`, up to its matching `}`. */
const bodyAt = (text, open) => {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
  }
  return '';
};

/**
 * The declared type a property's type text leads to: the first named type in a union, without
 * generics. '' for anything a member chain cannot continue through.
 */
const typeName = (t) => {
  t = t.trim();
  if (/=>/.test(t) || /\[\s*['"]/.test(t) || /\[\]\s*$/.test(t)) return '';   // function, indexed access, array
  for (const part of t.split('|').map((p) => p.trim())) {
    const name = part.match(IDENT)?.[0];
    if (!name || ['null', 'undefined', 'string', 'number', 'boolean', 'any', 'unknown', 'void', 'never', 'object',
      'Record', 'Partial', 'Required', 'Readonly', 'Array', 'Promise', 'Map', 'Set', 'Function'].includes(name)) continue;
    return name;
  }
  return '';
};

export const apiSurface = (dts) => {
  const text = dts.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const decls = {};      // name → { members: {name: typeText | {inline}}, parents: [] }
  const aliases = {};    // `type A = B;`

  for (const m of text.matchAll(/^\s*type\s+([A-Za-z_$][\w$]*)(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*=\s*([A-Za-z_$][\w$]*)(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*;/gm)) aliases[m[1]] = m[2];

  const parseBody = (owner, body) => {
    const members = {};
    for (const raw of splitMembers(body)) {
      const line = raw.replace(/^(?:readonly|static|public|protected|abstract|declare)\s+/g, '').replace(/^(?:readonly|static)\s+/, '');
      if (/^private\b/.test(raw)) continue;
      const m = line.match(/^([A-Za-z_$][\w$]*)\??\s*([(<:])/);
      if (!m || m[1] === 'constructor') continue;
      const [, name, sep] = m;
      if (sep !== ':') { if (!(name in members)) members[name] = ''; continue; }   // a method
      const type = line.slice(line.indexOf(':') + 1).trim();
      if (type.startsWith('{')) {
        const synthetic = `${owner}.${name}`;
        decls[synthetic] = { members: parseBody(synthetic, bodyAt(type, 0)), parents: [] };
        members[name] = synthetic;
      } else members[name] = typeName(type);
    }
    return members;
  };

  const head = /^\s*(?:declare\s+)?(?:interface|class)\s+([A-Za-z_$][\w$]*)(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?([^{;]*)\{/gm;
  let m;
  while ((m = head.exec(text))) {
    const [, name, heritage] = m;
    const open = m.index + m[0].length - 1;
    const parents = [...heritage.replace(/<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>/g, '').matchAll(/(?:extends|implements|,)\s*([A-Za-z_$][\w$]*)/g)].map((p) => p[1]);
    const members = parseBody(name, bodyAt(text, open));
    // Interfaces with the same name merge, as in TypeScript.
    decls[name] = decls[name]
      ? { members: { ...decls[name].members, ...members }, parents: [...decls[name].parents, ...parents] }
      : { members, parents };
  }

  const resolve = (n) => { const seen = new Set(); while (aliases[n] && !decls[n] && !seen.has(n)) { seen.add(n); n = aliases[n]; } return n; };
  const membersOf = (name, seen = new Set()) => {
    name = resolve(name);
    if (!decls[name] || seen.has(name)) return {};
    seen.add(name);
    const own = decls[name].members;
    const inherited = decls[name].parents.map((p) => membersOf(p, seen));
    return Object.assign({}, ...inherited, own);
  };

  // Everything reachable from the two roots, with member types resolved to declared names.
  const types = {};
  const queue = ['TinyMCE', 'Editor'];
  while (queue.length) {
    const name = queue.shift();
    if (types[name]) continue;
    const members = membersOf(name);
    if (!Object.keys(members).length) continue;
    const out = {};
    for (const [k, v] of Object.entries(members).sort(([a], [b]) => a.localeCompare(b))) {
      if (k.startsWith('_')) continue;
      const target = v ? resolve(v) : '';
      out[k] = target && (decls[target] || aliases[target]) ? target : '';
      if (out[k] && !types[out[k]]) queue.push(out[k]);
    }
    types[name] = out;
  }
  // One line per type in catalogue.json: `member:Type` where the chain continues, `member` where it stops.
  return Object.fromEntries(Object.entries(types).map(([t, ms]) => [t, Object.entries(ms).map(([k, v]) => (v ? `${k}:${v}` : k)).join(' ')]));
};
