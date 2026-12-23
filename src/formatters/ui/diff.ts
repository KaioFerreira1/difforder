export interface DiffLine {
  type: 'hunk' | 'del' | 'add' | 'ctx' | 'note';
  oldLn: number | '';
  newLn: number | '';
  text: string;
}

// Serialized into both the standalone file and the localhost client. Keep
// these functions self-contained so the browser needs no external scripts.
export function parseDiffLines(diffText: string): DiffLine[] {
  const lines = diffText.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const rows: DiffLine[] = [];
  let old = 0, next = 0, inHunk = false;
  for (const raw of lines) {
    const line = raw.replace(/\r$/, '');
    if (line.startsWith('diff --git ')) inHunk = false;
    const range = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (range) {
      inHunk = true;
      old = Number(range[1]);
      next = Number(range[2]);
      rows.push({ type: 'hunk', oldLn: '', newLn: '', text: line });
    } else if (inHunk) {
      // Headers beginning with +++ or --- only have special meaning before
      // the first hunk. Inside a hunk they can be ordinary source code.
      const text = line.slice(1);
      switch (line[0]) {
        case '+': rows.push({ type: 'add', oldLn: '', newLn: next++, text }); break;
        case '-': rows.push({ type: 'del', oldLn: old++, newLn: '', text }); break;
        case ' ': rows.push({ type: 'ctx', oldLn: old++, newLn: next++, text }); break;
        case '\\': rows.push({ type: 'note', oldLn: '', newLn: '', text: line }); break;
      }
    }
  }
  return rows;
}

export function renderPatch(rows: DiffLine[], split: boolean, escape: (s: string) => string, language: string | null,
  prefs: import('../../preferences.js').Values = {}, expanded = false): string {
  // Pair adjacent replacement lines. Compare short token sequences with bounded
  // memory, leaving long or unpaired lines to the regular line diff.
  const words = new Map<DiffLine, Set<number>>();
  function compare(left: DiffLine, right: DiffLine) {
    if (left.text.length + right.text.length > 4096) return;
    const tokens = (line: string) => line.match(/[\p{L}\p{N}_$]+|\s+|./gu) || [];
    const a = tokens(left.text), b = tokens(right.text);
    if (a.length * b.length > 12000 || !a.length || !b.length) return;
    const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
    for (let x = a.length - 1; x >= 0; x--) for (let y = b.length - 1; y >= 0; y--) {
      table[x]![y] = a[x] === b[y] ? 1 + table[x + 1]![y + 1]! : Math.max(table[x + 1]![y]!, table[x]![y + 1]!);
    }
    const old = new Set<number>(), next = new Set<number>();
    let x = 0, y = 0, l = 0, r = 0;
    while (x < a.length || y < b.length) {
      if (a[x] === b[y]) { l += a[x++]!.length; r += b[y++]!.length; }
      else if (y === b.length || x < a.length && table[x + 1]![y]! >= table[x]![y + 1]!) {
        for (let n = a[x++]!.length; n; n--) old.add(l++);
      } else for (let n = b[y++]!.length; n; n--) next.add(r++);
    }
    words.set(left, old);
    words.set(right, next);
  }
  if (prefs['editor.words']) {
    for (let n = 0; n < rows.length;) {
      if (rows[n]?.type !== 'del') { n++; continue; }
      const start = n;
      while (rows[n]?.type === 'del') n++;
      for (let k = 0; k < n - start && rows[n + k]?.type === 'add'; k++) compare(rows[start + k]!, rows[n + k]!);
    }
  }
  const lua = language === 'lua' || language === 'luau';
  const hashComments = ['python', 'ruby', 'php', 'elixir'].includes(language ?? '');
  const keywords = new Set(('as async await break case class const constructor continue def default do else elseif ' +
    'end enum export extends false fn for from func function if implements import in interface is let local match mod ' +
    'namespace new nil null of package private protected pub public readonly require return static struct super switch ' +
    'then this throw true try type typedef undefined using var while yield').split(' '));
  const types = new Set(['number', 'boolean', 'string', 'int', 'double', 'void', 'bool', 'any', 'never', 'unknown']);
  function highlight(row: DiffLine) {
    const text = row.text;
    const changed = words.get(row);
    const indent = prefs['editor.guides'] ? text.match(/^\s+/)?.[0].length || 0 : 0;
    function segment(start: number, end = text.length) {
      if (!changed && !indent && !prefs['editor.whitespace']) return escape(text.slice(start, end));
      let html = '';
      while (start < end) {
        const marked = changed?.has(start);
        let stop = start + 1;
        while (stop < end && marked === changed?.has(stop) && stop !== indent) stop++;
        let part = escape(text.slice(start, stop));
        if (prefs['editor.whitespace']) part = part.replace(/ +|\t/g, (ws) =>
          '<span class="space">' + (ws === '\t' ? '→' + ' '.repeat(Number(prefs['editor.tabSize']) - 1) : '·'.repeat(ws.length)) + '</span>');
        if (start < indent) part = '<span class="indent">' + part + '</span>';
        html += marked ? '<mark>' + part + '</mark>' : part;
        start = stop;
      }
      return html;
    }
    if (prefs['editor.syntax'] === false) return segment(0);
    const tokens = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/|--|#|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?/g;
    let result = '', cursor = 0;
    for (const token of text.matchAll(tokens)) {
      const i = token.index!, word = token[0];
      const comment = (word === '//' && !lua && !hashComments) || (word === '--' && lua) || (word === '#' && hashComments);
      const kind = comment ? 'comment' : /^["'`]/.test(word) ? 'string' : keywords.has(word) ? 'key' :
        types.has(word) || /^[A-Z]/.test(word) ? 'type' : /^\d/.test(word) ? 'number' :
        text[i + word.length] === '(' ? 'func' : '';
      if (!kind) continue;
      result += segment(cursor, i) + '<span class="syn-' + kind + '">' +
        segment(i, comment ? text.length : i + word.length) + '</span>';
      cursor = comment ? text.length : i + word.length;
      if (comment) break;
    }
    return result + segment(cursor);
  }
  const gutter = (n: number | '') => '<td class="line">' + n + '</td>';
  function code(row?: DiffLine) {
    if (!row) return '<td class="line gap"></td><td class="gap"></td>';
    const sign = row.type === 'add' ? '+' : row.type === 'del' ? '−' : '';
    return '<td class="code ' + row.type + '" data-sign="' + sign + '">' + highlight(row) + '</td>';
  }
  function half(row: DiffLine | undefined, right: boolean) {
    if (!row) return code();
    return gutter(right ? row.newLn : row.oldLn) + code(row);
  }
  function renderSplitDiff(start: number, out: string[]) {
    let end = start;
    while (rows[end]?.type === 'del') end++;
    const mid = end;
    while (rows[end]?.type === 'add') end++;
    for (let i = 0; i < Math.max(mid - start, end - mid); i++) {
      const left = start + i < mid ? rows[start + i] : undefined;
      const right = mid + i < end ? rows[mid + i] : undefined;
      out.push('<tr>' + half(left, false) + half(right, true) + '</tr>');
    }
    return end;
  }
  const folded = new Map<number, number>();
  if (prefs['editor.collapse'] && !expanded) {
    const keep = Number(prefs['editor.context']);
    for (let n = 0; n < rows.length;) {
      if (rows[n]?.type !== 'ctx') { n++; continue; }
      const start = n;
      while (rows[n]?.type === 'ctx') n++;
      const from = start + (rows[start - 1]?.type === 'hunk' ? 0 : keep);
      const to = n - (!rows[n] || rows[n]?.type === 'hunk' ? 0 : keep);
      if (to > from) folded.set(from, to);
    }
  }
  const out: string[] = [];
  let i = 0;
  while (i < rows.length) {
    const to = folded.get(i);
    if (to) {
      out.push(`<tr class="fold"><td colspan="${split ? 4 : 3}"><button data-do="context">Show ${to - i} unchanged lines</button></td></tr>`);
      i = to;
      continue;
    }
    const row = rows[i]!;
    if (row.type === 'hunk' || row.type === 'note') {
      out.push('<tr class="' + row.type + '"><td colspan="' + (split ? 4 : 3) + '">' + escape(row.text) + '</td></tr>');
    } else if (!split) {
      out.push('<tr class="unified-' + row.type + '">' + gutter(row.oldLn) + gutter(row.newLn) + code(row) + '</tr>');
    } else if (row.type === 'ctx') {
      out.push('<tr>' + half(row, false) + half(row, true) + '</tr>');
    } else {
      i = renderSplitDiff(i, out);
      continue;
    }
    i++;
  }
  const line = '<col class="gutter">';
  const columns = split ? line + '<col>' + line + '<col>' : line + line + '<col>';
  return '<table class="diff' + (split ? ' split' : '') + '" aria-label="File changes"><colgroup>' +
    columns + '</colgroup><tbody>' + out.join('') + '</tbody></table>';
}
