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

export function renderPatch(rows: DiffLine[], split: boolean, escape: (s: string) => string, language: string | null): string {
  const lua = language === 'lua' || language === 'luau';
  const hashComments = ['python', 'ruby', 'php', 'elixir'].includes(language ?? '');
  const keywords = new Set(('as async await break case class const constructor continue def default do else elseif ' +
    'end enum export extends false fn for from func function if implements import in interface is let local match mod ' +
    'namespace new nil null of package private protected pub public readonly require return static struct super switch ' +
    'then this throw true try type typedef undefined using var while yield').split(' '));
  const types = new Set(['number', 'boolean', 'string', 'int', 'double', 'void', 'bool', 'any', 'never', 'unknown']);
  function highlight(text: string) {
    const tokens = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/|--|#|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?/g;
    let result = '', cursor = 0;
    for (const token of text.matchAll(tokens)) {
      const i = token.index!, word = token[0];
      const comment = (word === '//' && !lua && !hashComments) || (word === '--' && lua) || (word === '#' && hashComments);
      const kind = comment ? 'comment' : /^["'`]/.test(word) ? 'string' : keywords.has(word) ? 'key' :
        types.has(word) || /^[A-Z]/.test(word) ? 'type' : /^\d/.test(word) ? 'number' :
        text[i + word.length] === '(' ? 'func' : '';
      if (!kind) continue;
      result += escape(text.slice(cursor, i)) + '<span class="syn-' + kind + '">' +
        escape(comment ? text.slice(i) : word) + '</span>';
      cursor = comment ? text.length : i + word.length;
      if (comment) break;
    }
    return result + escape(text.slice(cursor));
  }
  const gutter = (n: number | '') => '<td class="line">' + n + '</td>';
  function code(row?: DiffLine) {
    if (!row) return '<td class="line gap"></td><td class="gap"></td>';
    const sign = row.type === 'add' ? '+' : row.type === 'del' ? '−' : '';
    return '<td class="code ' + row.type + '" data-sign="' + sign + '">' + highlight(row.text) + '</td>';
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
  const out: string[] = [];
  let i = 0;
  while (i < rows.length) {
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
