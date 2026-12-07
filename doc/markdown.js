// The Doc block's page as Markdown: what a page is made of (its schema), its file read into it (`parse`), and written
// out of it (`serialize`). The file is what's kept, and Claude reads and changes it with its own tools, so nothing in it
// is ever lost: what the page can't show as a block of its own (HTML, a link defined by name, front matter) is kept as
// it's written, and written back. What's written back is written this page's way (`-` for a bullet, a table's columns
// lined up), so a file written otherwise is rewritten so, the first time it's changed here, saying all it said.
import { Schema, MarkdownParser, MarkdownSerializer, MarkdownIt, tableNodes } from './prosemirror.js';

// ---------------------------------------------------------------------------------------------------------------------
// What a page is made of.

/** A table's cell, aligned as its column is (`:--`, `:-:`, `--:`). */
const align = {
  default: null,
  getFromDOM: (dom) => dom.style.textAlign || null,
  setDOMAttr: (value, attrs) => {
    if (value) attrs.style = `text-align: ${value}`;
  },
};

export const schema = new Schema({
  nodes: {
    // Its front matter, and the links it defines by name, kept as they're written: neither is drawn.
    doc: { content: 'block+', attrs: { front: { default: '' }, references: { default: '' } } },
    paragraph: { content: 'inline*', group: 'block', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    heading: {
      attrs: { level: { default: 1 } },
      content: 'inline*',
      group: 'block',
      defining: true,
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
      toDOM: (node) => [`h${node.attrs.level}`, 0],
    },
    blockquote: { content: 'block+', group: 'block', defining: true, parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    // A callout, as GitHub and Obsidian write one (`> [!note]`): its kind, and its fold (`+`, `-`) as it's written.
    callout: {
      attrs: { kind: { default: 'note' }, fold: { default: '' } },
      content: 'block+',
      group: 'block',
      defining: true,
      parseDOM: [{ tag: 'div.callout', getAttrs: (dom) => ({ kind: dom.dataset.kind || 'note' }) }],
      toDOM: (node) => ['div', { class: 'callout', 'data-kind': node.attrs.kind }, 0],
    },
    // A dropdown: what it says (its summary), then what it holds, as HTML writes one (`<details>`).
    details: {
      attrs: { open: { default: false } },
      content: 'summary block+',
      group: 'block',
      defining: true,
      parseDOM: [{ tag: 'details', getAttrs: (dom) => ({ open: dom.hasAttribute('open') }) }],
      toDOM: (node) => ['details', node.attrs.open ? { open: '' } : {}, 0],
    },
    summary: { content: 'inline*', defining: true, parseDOM: [{ tag: 'summary' }, { tag: 'div.summary' }], toDOM: () => ['div', { class: 'summary' }, 0] },
    code_block: {
      attrs: { language: { default: '' } },
      content: 'text*',
      marks: '',
      group: 'block',
      code: true,
      defining: true,
      parseDOM: [{ tag: 'pre', preserveWhitespace: 'full', getAttrs: (dom) => ({ language: dom.dataset.language || '' }) }],
      toDOM: (node) => ['pre', { 'data-language': node.attrs.language || null }, ['code', 0]],
    },
    // HTML written on lines of its own, kept as it's written.
    html_block: { content: 'text*', marks: '', group: 'block', code: true, parseDOM: [{ tag: 'pre.html', preserveWhitespace: 'full' }], toDOM: () => ['pre', { class: 'html' }, 0] },
    horizontal_rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    bullet_list: {
      attrs: { tight: { default: true } },
      content: 'list_item+',
      group: 'block',
      parseDOM: [{ tag: 'ul', getAttrs: (dom) => ({ tight: dom.dataset.tight !== 'false' }) }],
      toDOM: (node) => ['ul', { 'data-tight': String(node.attrs.tight) }, 0],
    },
    ordered_list: {
      attrs: { order: { default: 1 }, tight: { default: true } },
      content: 'list_item+',
      group: 'block',
      parseDOM: [{ tag: 'ol', getAttrs: (dom) => ({ order: Number(dom.getAttribute('start') ?? 1) || 1, tight: dom.dataset.tight !== 'false' }) }],
      toDOM: (node) => ['ol', { start: node.attrs.order === 1 ? null : node.attrs.order, 'data-tight': String(node.attrs.tight) }, 0],
    },
    // An item of a list: a checklist's, ticked or not (`- [x]`), when `checked` isn't null.
    list_item: {
      attrs: { checked: { default: null } },
      content: 'paragraph block*',
      defining: true,
      parseDOM: [{ tag: 'li', getAttrs: (dom) => ({ checked: dom.dataset.checked === undefined ? null : dom.dataset.checked === 'true' }) }],
      toDOM: (node) => ['li', node.attrs.checked === null ? {} : { 'data-checked': String(node.attrs.checked) }, 0],
    },
    ...tableNodes({ tableGroup: 'block', cellContent: 'paragraph', cellAttributes: { align } }),
    text: { group: 'inline' },
    // A picture, or a video: a file of its block's (`Sketch.png`), or on the web.
    image: {
      inline: true,
      group: 'inline',
      draggable: true,
      attrs: { src: {}, alt: { default: '' }, title: { default: null } },
      parseDOM: [{ tag: 'img[src]', getAttrs: (dom) => ({ src: dom.getAttribute('src'), alt: dom.getAttribute('alt') ?? '', title: dom.getAttribute('title') }) }],
      toDOM: (node) => ['img', { src: node.attrs.src, alt: node.attrs.alt, title: node.attrs.title }],
    },
    // A date, as HTML writes one (`<time datetime="2026-12-06">Dec 6, 2026</time>`): its words as written, till it's changed.
    date: {
      inline: true,
      group: 'inline',
      atom: true,
      attrs: { date: {}, text: { default: null } },
      parseDOM: [{ tag: 'time[datetime]', getAttrs: (dom) => ({ date: dom.getAttribute('datetime'), text: dom.textContent }) }],
      toDOM: (node) => ['time', { datetime: node.attrs.date }, dateWords(node.attrs)],
    },
    // HTML written among words (`<kbd>`, a comment), kept as it's written.
    html_inline: {
      inline: true,
      group: 'inline',
      atom: true,
      attrs: { html: {} },
      parseDOM: [{ tag: 'span.html', getAttrs: (dom) => ({ html: dom.textContent }) }],
      toDOM: (node) => ['span', { class: 'html' }, node.attrs.html],
    },
    hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
  },
  marks: {
    em: { parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
    strong: {
      parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: (dom) => dom.style.fontWeight !== 'normal' && null }, { style: 'font-weight', getAttrs: (value) => /^(bold(er)?|[5-9]\d{2,})$/.test(value) && null }],
      toDOM: () => ['strong', 0],
    },
    strike: { parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' }, { style: 'text-decoration=line-through' }], toDOM: () => ['s', 0] },
    // A link: to the web, or a mention of an object (`mixer://<its id>`). One written as its address alone, as it was
    // written (`form`: `bare`, `https://…`; `angle`, `<https://…>`), is written so again while its words are its address.
    link: {
      attrs: { href: {}, title: { default: null }, form: { default: null } },
      inclusive: false,
      parseDOM: [{ tag: 'a[href]', getAttrs: (dom) => ({ href: dom.getAttribute('href'), title: dom.getAttribute('title'), form: ['bare', 'angle'].includes(dom.dataset.form) ? dom.dataset.form : null }) }],
      toDOM: (mark) => ['a', { href: mark.attrs.href, title: mark.attrs.title, 'data-form': mark.attrs.form, rel: 'noopener noreferrer' }, 0],
    },
    code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
  },
});

/** A date's words: as written, or, written here, as it's said in English (`Dec 6, 2026`). */
export function dateWords({ date, text }) {
  if (text) return text;
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return date;
  return day.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Reading: markdown-it reads the file (CommonMark, GitHub's tables and strikethrough, HTML, and addresses written out as
// links), then what it reads is made what a page has.

const md = new MarkdownIt('default', { html: true, linkify: true });
// Addresses are kept as they're written (a file's name with a space in it, `My photo.jpg`), never encoded.
md.normalizeLink = (url) => url;
md.normalizeLinkText = (url) => url;
// Only addresses with their scheme (`https://`, `mailto:`) are links: never words that look like one (`Plan.md`).
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });

// The links it defines by name (`[name]: https://…`), as they're written, to be written back: markdown-it reads them
// into the links that use them, and keeps no word of them.
const defines = md.block.ruler.__rules__.find((rule) => rule.name === 'reference').fn;
md.block.ruler.at('reference', (state, start, end, silent) => {
  const found = defines(state, start, end, silent);
  if (found && !silent) {
    const lines = [];
    for (let line = start; line < state.line; line++) lines.push(state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]));
    (state.env.definitions ??= []).push(lines.join('\n'));
  }
  return found;
});

const DETAILS = /^<details(\s+open(?:\s*=\s*(?:""|''|"open"|'open'|open))?)?\s*>\s*(?:<summary>([\s\S]*?)<\/summary>\s*)?$/i;
const DETAILS_END = /^<\/details\s*>\s*$/i;
const CALLOUT = /^\[!([A-Za-z][\w-]*)\]([+-]?)/;
const TASK = /^\[([ xX])\](?=[ \t]|$)/;
const TIME = /^<time\s+datetime\s*=\s*(["'])(\d{4}-\d{2}-\d{2})\1\s*>$/i;
const TIME_END = /^<\/time\s*>$/i;
const BREAK = /^<br\s*\/?>$/i;

md.core.ruler.push('doc', (state) => {
  if (state.inlineMode) return;
  const { Token } = state;
  let tokens = state.tokens;
  for (const token of tokens) if (token.type === 'inline' && token.children) token.children = inlineOf(token.children, Token);

  // Dropdowns: `<details>` (and its `<summary>`), what it holds, and its `</details>`, at one level.
  const pairs = new Map();
  const open = [];
  tokens.forEach((token, i) => {
    if (token.type !== 'html_block') return;
    if (DETAILS.test(token.content.trim())) open.push(i);
    else if (DETAILS_END.test(token.content.trim()) && open.length && tokens[open.at(-1)].level === token.level) pairs.set(open.pop(), i);
  });
  if (pairs.size) {
    const ends = new Set(pairs.values());
    const out = [];
    tokens.forEach((token, i) => {
      if (pairs.has(i)) {
        const [, opened, said = ''] = DETAILS.exec(token.content.trim());
        const start = new Token('details_open', 'details', 1);
        start.meta = { open: Boolean(opened) };
        start.level = token.level;
        out.push(start, new Token('summary_open', 'summary', 1));
        const words = new Token('inline', '', 0);
        words.content = said.trim();
        words.children = said.trim() ? md.parseInline(said.trim(), state.env)[0].children : [];
        out.push(words, new Token('summary_close', 'summary', -1));
      } else if (ends.has(i)) out.push(Object.assign(new Token('details_close', 'details', -1), { level: token.level }));
      else out.push(token);
    });
    tokens = out;
  }

  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    // A callout: a quote whose first words are its kind (`[!note]`), taken off.
    if (token.type === 'blockquote_open' && tokens[i + 1]?.type === 'paragraph_open' && tokens[i + 2]?.type === 'inline') {
      const words = tokens[i + 2];
      const first = words.children?.[0];
      const found = first?.type === 'text' ? CALLOUT.exec(first.content) : null;
      if (found) {
        const end = tokens.findIndex((one, n) => n > i && one.type === 'blockquote_close' && one.level === token.level);
        if (end !== -1) {
          token.type = 'callout_open';
          token.meta = { kind: found[1], fold: found[2] };
          tokens[end].type = 'callout_close';
          first.content = first.content.slice(found[0].length).replace(/^[ \t]+/, '');
          if (!first.content) words.children.shift();
          if (words.children[0]?.type === 'softbreak') words.children.shift();
          words.content = words.content.slice(found[0].length).replace(/^[ \t]*\n?/, '');
          if (words.children.length === 0) {
            // Its kind alone on its first line, and nothing after it there: no words of its own.
            out.push(token);
            i += 3;
            continue;
          }
        }
      }
    }
    // A checklist's item: a list's item whose first words are its box (`[ ]`, `[x]`), taken off.
    if (token.type === 'list_item_open' && tokens[i + 1]?.type === 'paragraph_open' && tokens[i + 2]?.type === 'inline') {
      const words = tokens[i + 2];
      const first = words.children?.[0];
      const found = first?.type === 'text' ? TASK.exec(first.content) : null;
      if (found) {
        token.meta = { checked: found[1] !== ' ' };
        first.content = first.content.slice(found[0].length).replace(/^[ \t]/, '');
        if (!first.content) words.children.shift();
        words.content = words.content.slice(found[0].length).replace(/^[ \t]/, '');
      }
    }
    out.push(token);
    // A table's cell holds a paragraph.
    if ((token.type === 'th_open' || token.type === 'td_open') && tokens[i + 1]?.type === 'inline') {
      out.push(new Token('paragraph_open', 'p', 1), tokens[i + 1], new Token('paragraph_close', 'p', -1));
      i += 1;
    } else if ((token.type === 'th_open' || token.type === 'td_open') && tokens[i + 1]?.type !== 'inline') {
      out.push(new Token('paragraph_open', 'p', 1), new Token('paragraph_close', 'p', -1));
    }
  }
  state.tokens = out;
});

/** Words as a page has them: a date written as HTML (`<time datetime="…">…</time>`) one date, and `<br>` a break. */
function inlineOf(children, Token) {
  const out = [];
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type === 'html_inline' && BREAK.test(child.content)) {
      out.push(new Token('hardbreak', 'br', 0));
      continue;
    }
    const time = child.type === 'html_inline' ? TIME.exec(child.content) : null;
    if (time) {
      let end = i + 1;
      while (end < children.length && children[end].type === 'text') end++;
      if (end < children.length && children[end].type === 'html_inline' && TIME_END.test(children[end].content)) {
        const date = new Token('date', 'time', 0);
        date.meta = { date: time[2], text: children.slice(i + 1, end).map((one) => one.content).join('') || null };
        out.push(date);
        i = end;
        continue;
      }
    }
    out.push(child);
  }
  return out;
}

const alignOf = (token) => /text-align:\s*(left|center|right)/.exec(token.attrGet('style') ?? '')?.[1] ?? null;
/** Whether a list is written tight, its items with no line between them. */
function listIsTight(tokens, i) {
  while (++i < tokens.length) if (tokens[i].type !== 'list_item_open') return tokens[i].hidden;
  return false;
}

const parser = new MarkdownParser(schema, md, {
  blockquote: { block: 'blockquote' },
  callout: { block: 'callout', getAttrs: (token) => token.meta },
  details: { block: 'details', getAttrs: (token) => token.meta },
  summary: { block: 'summary' },
  paragraph: { block: 'paragraph' },
  list_item: { block: 'list_item', getAttrs: (token) => ({ checked: token.meta?.checked ?? null }) },
  bullet_list: { block: 'bullet_list', getAttrs: (_, tokens, i) => ({ tight: listIsTight(tokens, i) }) },
  ordered_list: { block: 'ordered_list', getAttrs: (token, tokens, i) => ({ order: token.attrGet('start') === null ? 1 : Number(token.attrGet('start')), tight: listIsTight(tokens, i) }) },
  heading: { block: 'heading', getAttrs: (token) => ({ level: Number(token.tag.slice(1)) }) },
  code_block: { block: 'code_block', noCloseToken: true },
  fence: { block: 'code_block', getAttrs: (token) => ({ language: token.info.trim() }), noCloseToken: true },
  html_block: { block: 'html_block', noCloseToken: true },
  hr: { node: 'horizontal_rule' },
  image: { node: 'image', getAttrs: (token) => ({ src: token.attrGet('src'), title: token.attrGet('title') || null, alt: token.content || '' }) },
  hardbreak: { node: 'hard_break' },
  html_inline: { node: 'html_inline', getAttrs: (token) => ({ html: token.content }) },
  date: { node: 'date', getAttrs: (token) => token.meta },
  table: { block: 'table' },
  thead: { ignore: true },
  tbody: { ignore: true },
  tr: { block: 'table_row' },
  th: { block: 'table_header', getAttrs: (token) => ({ align: alignOf(token) }) },
  td: { block: 'table_cell', getAttrs: (token) => ({ align: alignOf(token) }) },
  em: { mark: 'em' },
  strong: { mark: 'strong' },
  s: { mark: 'strike' },
  link: {
    mark: 'link',
    getAttrs: (token) => ({ href: token.attrGet('href'), title: token.attrGet('title') || null, form: token.markup === 'linkify' ? 'bare' : token.markup === 'autolink' ? 'angle' : null }),
  },
  code_inline: { mark: 'code', noCloseToken: true },
});

/** Front matter (YAML between two lines of `---` at its start), with the blank lines after it. */
const FRONT = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)(?:[ \t]*\n)*/;

/** A page, read from its text. */
export function parse(text) {
  text = String(text ?? '').replace(/\r\n?/g, '\n');
  const front = FRONT.exec(text)?.[0] ?? '';
  const env = {};
  const read = parser.parse(text.slice(front.length), env);
  return schema.node('doc', { front, references: (env.definitions ?? []).join('\n') }, read.content);
}

// ---------------------------------------------------------------------------------------------------------------------
// Writing: each part of a page as Markdown, its words escaped only where they'd read as more than words.

const isSpace = (c) => c === '' || /\s/.test(c);
const isWord = (c) => /[\p{L}\p{N}]/u.test(c);
const PUNCTUATION = /[!-/:-@[-`{-~]/;

/**
 * Words, escaped so they read as only themselves: each mark that would start something (emphasis, code, a link, HTML)
 * escaped, and, at a line's start, what would start a block there (a heading, a list, a quote). `line`: they start a
 * line; `link`: they're a link's words.
 */
export function escapeWords(text, { line = false, link = false } = {}) {
  const lines = text.split('\n');
  return lines
    .map((words, n) => {
      // A line's spaces at its end (a break, two of them) and at its start (code, four) are none of its words.
      if (n < lines.length - 1) words = words.replace(/[ \t]+$/, '');
      const starts = n > 0 || line;
      if (starts) words = words.replace(/^[ \t]+/, '');
      let out = '';
      for (let i = 0; i < words.length; i++) {
        const c = words[i];
        const before = i > 0 ? words[i - 1] : n > 0 || line ? ' ' : '';
        const after = i + 1 < words.length ? words[i + 1] : n < lines.length - 1 ? ' ' : '';
        let escaped = false;
        if (c === '\\') escaped = after === '' || PUNCTUATION.test(after);
        else if (c === '`') escaped = true;
        else if (c === '*') escaped = !(before !== '' && /\s/.test(before) && after !== '' && /\s/.test(after));
        else if (c === '_') escaped = !((isWord(before) && isWord(after)) || (before !== '' && /\s/.test(before) && after !== '' && /\s/.test(after)));
        else if (c === '~') escaped = before === '~' || after === '~';
        else if (c === '[') escaped = link || words.indexOf(']', i) > i;
        else if (c === ']') escaped = link;
        else if (c === '<') escaped = /[A-Za-z/!?]/.test(after);
        else if (c === '&') escaped = /^&(#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});/i.test(words.slice(i));
        out += escaped ? `\\${c}` : c;
      }
      if (starts) {
        out = out
          .replace(/^(#{1,6})(?=[ \t]|$)/, '\\$1')
          .replace(/^([>+*-])(?=[ \t]|$)/, '\\$1')
          .replace(/^>/, '\\>')
          .replace(/^(\d{1,9})([.)])(?=[ \t]|$)/, '$1\\$2')
          .replace(/^(=+|-+)([ \t]*)$/, '\\$1$2');
      }
      return out;
    })
    .join('\n');
}

/** An address as a link's or a picture's (`<…>` when it has a space, or a bracket, in it). */
const address = (href) => (/[\s<>()\\]/.test(href) || href === '' ? `<${href.replace(/</g, '%3C').replace(/>/g, '%3E')}>` : href);
const titled = (title) => (title ? ` "${title.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : '');

/** The longest run of backticks in a code mark's words, and the marks around it. */
function backticksFor(node, side) {
  let longest = 0;
  if (node.isText) for (const found of node.text.matchAll(/`+/g)) longest = Math.max(longest, found[0].length);
  let result = longest > 0 && side > 0 ? ' `' : '`';
  result += '`'.repeat(longest);
  if (longest > 0 && side < 0) result += ' ';
  return result;
}
/** Whether a link is written as its address alone (`https://…`, `<https://…>`): its words are its address. */
function plain(mark, parent, index) {
  if (!mark.attrs.form || mark.attrs.title) return false;
  const words = parent.child(index);
  if (!words.isText || words.text !== mark.attrs.href || words.marks.at(-1) !== mark) return false;
  return index === parent.childCount - 1 || !mark.isInSet(parent.child(index + 1).marks);
}

/** How many lists of its kind are right before a list: Markdown reads two lists one after another as one, unless
 *  their marks differ (`-` then `*`, `1.` then `1)`). */
function listsBefore(node, parent, index) {
  let count = 0;
  while (index - count - 1 >= 0 && parent.child(index - count - 1).type === node.type) count++;
  return count;
}

/** A table's cell, as one line: its pipes escaped, a break written as `<br>`. */
function cellOf(cell) {
  const out = serializer.serialize(cell, { inTable: true }).replace(/\n+/g, ' ').trim();
  return out.replace(/(\\*)\|/g, (found, slashes) => (slashes.length % 2 ? found : `${slashes}\\|`));
}

const serializer = new MarkdownSerializer(
  {
    paragraph(state, node) {
      state.renderInline(node);
      state.closeBlock(node);
    },
    heading(state, node) {
      state.write(`${'#'.repeat(node.attrs.level)} `);
      state.renderInline(node, false);
      state.closeBlock(node);
    },
    blockquote(state, node) {
      state.wrapBlock('> ', null, node, () => state.renderContent(node));
    },
    callout(state, node) {
      state.wrapBlock('> ', null, node, () => {
        state.write(`[!${node.attrs.kind}]${node.attrs.fold}`);
        state.ensureNewLine();
        state.renderContent(node);
      });
    },
    details(state, node) {
      state.write(node.attrs.open ? '<details open>' : '<details>');
      state.ensureNewLine();
      node.forEach((child, _, i) => {
        if (i === 0) {
          state.write('<summary>');
          state.renderInline(child, false);
          state.write('</summary>');
          state.closeBlock(child);
        } else state.render(child, node, i);
      });
      state.write('</details>');
      state.closeBlock(node);
    },
    summary(state, node) {
      state.renderInline(node, false);
      state.closeBlock(node);
    },
    code_block(state, node) {
      const runs = node.textContent.match(/`{3,}/g);
      const fence = runs ? '`'.repeat(Math.max(...runs.map((run) => run.length)) + 1) : '```';
      state.write(`${fence}${node.attrs.language}\n`);
      state.text(node.textContent, false);
      state.ensureNewLine();
      state.write(fence);
      state.closeBlock(node);
    },
    html_block(state, node) {
      state.text(node.textContent, false);
      state.closeBlock(node);
    },
    horizontal_rule(state, node) {
      state.write('---');
      state.closeBlock(node);
    },
    bullet_list(state, node, parent, index) {
      const mark = listsBefore(node, parent, index) % 2 ? '*' : '-';
      state.renderList(node, '  ', () => `${mark} `);
    },
    ordered_list(state, node, parent, index) {
      const start = node.attrs.order ?? 1;
      const widest = String(start + node.childCount - 1).length;
      const mark = listsBefore(node, parent, index) % 2 ? ')' : '.';
      state.renderList(node, ' '.repeat(widest + 2), (i) => `${String(start + i).padStart(widest)}${mark} `);
    },
    list_item(state, node) {
      if (node.attrs.checked !== null) state.write(node.attrs.checked ? '[x] ' : '[ ] ');
      state.renderContent(node);
    },
    table(state, node) {
      const rows = [];
      node.forEach((row) => {
        const cells = [];
        row.forEach((cell) => cells.push(cellOf(cell)));
        rows.push(cells);
      });
      const width = Math.max(1, ...rows.map((cells) => cells.length));
      const aligns = [];
      node.firstChild?.forEach((cell, _, i) => (aligns[i] = cell.attrs.align));
      for (const cells of rows) while (cells.length < width) cells.push('');
      const widths = Array.from({ length: width }, (_, c) => Math.max(3, ...rows.map((cells) => cells[c].length)));
      const line = (cells) => `| ${cells.map((cell, c) => cell.padEnd(widths[c])).join(' | ')} |`;
      const rule = widths.map((w, c) => (aligns[c] === 'center' ? `:${'-'.repeat(w - 2)}:` : aligns[c] === 'right' ? `${'-'.repeat(w - 1)}:` : aligns[c] === 'left' ? `:${'-'.repeat(w - 1)}` : '-'.repeat(w)));
      state.text([line(rows[0] ?? []), `| ${rule.join(' | ')} |`, ...rows.slice(1).map(line)].join('\n'), false);
      state.closeBlock(node);
    },
    image(state, node) {
      state.text(`![${escapeWords(node.attrs.alt ?? '', { link: true })}](${address(node.attrs.src)}${titled(node.attrs.title)})`, false);
    },
    date(state, node) {
      const words = dateWords(node.attrs).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      state.text(`<time datetime="${node.attrs.date}">${words}</time>`, false);
    },
    html_inline(state, node) {
      state.text(node.attrs.html, false);
    },
    hard_break(state, node, parent, index) {
      for (let i = index + 1; i < parent.childCount; i++) {
        if (parent.child(i).type !== node.type) {
          state.text(state.options.inTable ? '<br>' : '\\\n', false);
          return;
        }
      }
    },
    text(state, node) {
      if (state.inAutolink) return state.text(node.text, false);
      const inline = state.inlineContext;
      const line = !state.options.inTable && (!inline || (inline.start && !inline.text) || inline.text.endsWith('\n'));
      const link = node.marks.some((mark) => mark.type.name === 'link');
      state.text(escapeWords(node.text, { line, link }), false);
    },
  },
  {
    em: { open: '*', close: '*', mixable: true, expelEnclosingWhitespace: true },
    strong: { open: '**', close: '**', mixable: true, expelEnclosingWhitespace: true },
    strike: { open: '~~', close: '~~', mixable: true, expelEnclosingWhitespace: true },
    link: {
      open(state, mark, parent, index) {
        state.inAutolink = plain(mark, parent, index) ? mark.attrs.form : undefined;
        return state.inAutolink === 'angle' ? '<' : state.inAutolink === 'bare' ? '' : '[';
      },
      close(state, mark) {
        const form = state.inAutolink;
        state.inAutolink = undefined;
        if (form === 'angle') return '>';
        if (form === 'bare') return '';
        return `](${address(mark.attrs.href)}${titled(mark.attrs.title)})`;
      },
      mixable: true,
    },
    code: {
      open: (_state, _mark, parent, index) => backticksFor(parent.child(index), -1),
      close: (_state, _mark, parent, index) => backticksFor(parent.child(index - 1), 1),
      escape: false,
    },
  },
);

/** A page's text: its front matter, what it says, and the links it defines by name, ending with a line's end. */
export function serialize(doc) {
  const body = serializer.serialize(doc, { tightLists: true });
  let out = doc.attrs.front + body;
  if (doc.attrs.references) out += `${body ? '\n\n' : ''}${doc.attrs.references}`;
  return out && !out.endsWith('\n') ? `${out}\n` : out;
}

// ---------------------------------------------------------------------------------------------------------------------
// What's read of a page.

/** Whether a picture's address is a file of its block's (`Sketch.png`), not on the web. */
export const isOwnFile = (src) => typeof src === 'string' && src !== '' && !/^[a-z][a-z\d+.-]*:/i.test(src) && !src.startsWith('/') && !src.includes('..');

/** The files of its block's that a page shows, each once, in order. */
export function filesOf(doc) {
  const found = [];
  doc.descendants((node) => {
    if (node.type.name === 'image' && isOwnFile(node.attrs.src) && !found.includes(node.attrs.src)) found.push(node.attrs.src);
  });
  return found;
}

/** The name a page gives: its first words (a heading's, or any block's), at most 60 characters, cut between words. */
export function titleOf(doc) {
  let words = '';
  doc.descendants((node) => {
    if (words) return false;
    if (node.isTextblock && node.type.name !== 'code_block' && node.type.name !== 'html_block') {
      words = node.textContent.replace(/\s+/g, ' ').trim();
      return false;
    }
    return true;
  });
  if (words.length > 60) words = words.slice(0, 61).replace(/\s+\S*$/, '') || words.slice(0, 60);
  return words.replace(/[.\s]+$/, '');
}
