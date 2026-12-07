// Markdown as the Agent shows what agents say: a copy of the shell's markdown.ts, its types taken out.
/**
 * Markdown as the chat shows an agent's answers: paragraphs, headings, lists (nested, and of tasks), quotes, code, tables,
 * rules, and, inline, code, emphasis, struck text, and links: a web page's opening in a tab of its own, an object's
 * (`mixer://<id>`) opening it. Everything said is escaped: no HTML of its own is ever drawn. Text still streaming (a fence
 * not closed yet) is drawn as far as it goes.
 */

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A link's address, as a link may go: a web page, an email, or an object of Mixer's; none, otherwise. */
function hrefOf(url) {
  const object = /^mixer:\/\/([0-9a-f-]{36})(?:\/[^\s]*)?$/i.exec(url);
  if (object) return { href: '#', object: object[1] };
  if (/^(https?:|mailto:)/i.test(url)) return { href: url };
  return null;
}

/** Emphasis, escaped: strong, emphasized, and struck text. */
const emphasis = (text) =>
  escape(text)
    .replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, '$1')
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '<strong>$2</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]*?\S)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_(?=\S)([^_]*?\S)_(?![_\w])/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');

/** Inline markdown, escaped. */
export function inline(text) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  let out = text
    // Code first: nothing in it is anything but itself.
    .replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (_, _ticks, code) => keep(`<code>${escape(code.replace(/^ (.*) $/s, '$1'))}</code>`))
    // Links, and pictures as links to them.
    .replace(/!?\[((?:[^\]\\]|\\.)*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (whole, label, url) => {
      const to = hrefOf(url);
      if (!to) return whole;
      const shown = emphasis(label) || escape(url);
      return keep(to.object ? `<a href="#" class="mention" data-object="${escape(to.object)}">${shown}</a>` : `<a href="${escape(to.href)}" target="_blank" rel="noopener noreferrer">${shown}</a>`);
    })
    // A bare web address is a link too.
    .replace(/\bhttps?:\/\/[^\s<>()]+[^\s<>().,;:!?'"’”]/g, (url) => keep(`<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(url)}</a>`));
  out = emphasis(out);
  return out.replace(/\u0000(\d+)\u0000/g, (_, n) => kept[Number(n)]);
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)\s*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const ROW = /^\s*\|?(.+?)\|?\s*$/;
const DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** Markdown, as HTML, escaped. */
export function markdown(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let at = 0;
  const blank = (line) => line.trim() === '';
  while (at < lines.length) {
    const line = lines[at];
    if (blank(line)) {
      at++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const code = [];
      at++;
      while (at < lines.length && !new RegExp(`^ {0,3}${fence[1][0]}{${fence[1].length},}\\s*$`).test(lines[at])) code.push(lines[at++]);
      at++;
      out.push(`<pre><code${fence[2] ? ` data-lang="${escape(fence[2])}"` : ''}>${escape(code.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const level = Math.min(heading[1].length + 2, 6);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      at++;
      continue;
    }
    if (RULE.test(line)) {
      out.push('<hr>');
      at++;
      continue;
    }
    if (QUOTE.test(line)) {
      const quoted = [];
      while (at < lines.length && QUOTE.test(lines[at])) quoted.push(QUOTE.exec(lines[at++])[1]);
      out.push(`<blockquote>${markdown(quoted.join('\n'))}</blockquote>`);
      continue;
    }
    if (ITEM.test(line)) {
      const items = [];
      const [, indent, mark] = ITEM.exec(line);
      // A list of another kind (numbered after bullets) at its indent is a list of its own.
      const other = (next) => {
        const item = ITEM.exec(next);
        return item !== null && item[1].length <= indent.length && /\d/.test(item[2]) !== /\d/.test(mark);
      };
      while (at < lines.length && !(items.length > 0 && other(lines[at])) && (ITEM.test(lines[at]) || (!blank(lines[at]) && /^\s+/.test(lines[at])) || (blank(lines[at]) && at + 1 < lines.length && (ITEM.test(lines[at + 1]) || /^\s{2,}/.test(lines[at + 1]))))) items.push(lines[at++]);
      out.push(list(items));
      continue;
    }
    if (line.includes('|') && at + 1 < lines.length && DIVIDER.test(lines[at + 1])) {
      const cells = (row) => ROW.exec(row)[1].split(/(?<!\\)\|/).map((cell) => cell.trim());
      const head = cells(line);
      const aligns = cells(lines[at + 1]).map((cell) => (cell.startsWith(':') && cell.endsWith(':') ? 'center' : cell.endsWith(':') ? 'right' : ''));
      at += 2;
      const body = [];
      while (at < lines.length && !blank(lines[at]) && lines[at].includes('|')) body.push(cells(lines[at++]));
      const cell = (tag, text, n) => `<${tag}${aligns[n] ? ` style="text-align:${aligns[n]}"` : ''}>${inline(text)}</${tag}>`;
      out.push(`<div class="table"><table><thead><tr>${head.map((one, n) => cell('th', one, n)).join('')}</tr></thead><tbody>${body.map((row) => `<tr>${head.map((_, n) => cell('td', row[n] ?? '', n)).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    const paragraph = [];
    while (at < lines.length && !blank(lines[at]) && !FENCE.test(lines[at]) && !HEADING.test(lines[at]) && !QUOTE.test(lines[at]) && !ITEM.test(lines[at]) && !RULE.test(lines[at])) paragraph.push(lines[at++].trim());
    if (paragraph.length === 0) paragraph.push(lines[at++].trim());
    out.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
  }
  return out.join('');
}

/** A list, its items' lines (and theirs, indented under them, nested), as HTML. */
function list(lines) {
  const first = ITEM.exec(lines[0]);
  const indent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const start = ordered ? Number.parseInt(first[2], 10) : 1;
  const items = [];
  for (const line of lines) {
    const item = ITEM.exec(line);
    if (item && item[1].length <= indent) items.push([item[3]]);
    else items.at(-1)?.push(line.slice(Math.min(indent + 2, line.length - line.trimStart().length)));
  }
  const drawn = items.map(([head, ...rest]) => {
    const task = /^\[([ xX])\]\s+(.*)$/.exec(head);
    const label = task ? `<span class="task">${task[1] === ' ' ? '☐' : '☑'}</span> ${inline(task[2])}` : inline(head);
    const under = rest.join('\n').trim();
    return `<li>${label}${under ? markdown(rest.join('\n')) : ''}</li>`;
  });
  return ordered ? `<ol${start !== 1 ? ` start="${start}"` : ''}>${drawn.join('')}</ol>` : `<ul>${drawn.join('')}</ul>`;
}
