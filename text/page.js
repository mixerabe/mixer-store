// The Text block's page: its Markdown, written in where it's read. It's one surface, never a page to read and another to
// write in: each line is drawn as it reads (a heading as a heading, a link as its words, a box to tick), but the lines
// being written in, where the caret or a selection is, which show their Markdown as it's written. It styles text and
// nothing more: every line stays a line, never drawn as something else (a table's lines are as they're written, in
// code's type; front matter, faint). Its text is the file's, as it's written, to the character: nothing here rewrites it.
import {
  EditorState, StateField, StateEffect, Prec, EditorView, Decoration, WidgetType, ViewPlugin, keymap, placeholder,
  syntaxTree, indentUnit, defaultKeymap, history, historyKeymap, indentMore, indentLess, markdownLanguage,
  insertNewlineContinueMarkup, deleteMarkupBackward, pasteURLAsLink, Transaction,
} from './codemirror.js';

/** What the page asks of the view it's in: to open an object mentioned. */
const hooks = { open: (id) => {} };

// ---------------------------------------------------------------------------------------------------------------------
// Whether it's written in, and where: what's drawn as it reads depends on it.

/** Whether the page has the keyboard: without it, every line is drawn as it reads. */
const focusSet = StateEffect.define();
const focused = StateField.define({
  create: () => false,
  update: (value, tr) => tr.effects.reduce((was, effect) => (effect.is(focusSet) ? effect.value : was), value),
});
const focusing = EditorView.focusChangeEffect.of((_, now) => focusSet.of(now));

/** The objects its text mentions, by id: each `{ name }`, `'gone'` (deleted), or `'mix'` (a mix, mentioned by none). */
export const namesSet = StateEffect.define();
const names = StateField.define({
  create: () => new Map(),
  update: (value, tr) => tr.effects.reduce((was, effect) => (effect.is(namesSet) ? effect.value : was), value),
});
/** Says what the objects its text mentions are named (or that they're gone, or mixes). */
export function setNames(view, map) {
  view.dispatch({ effects: namesSet.of(map) });
}

/** The lines being written in: those the selection touches, while the page has the keyboard. */
function writtenIn(state) {
  if (!state.field(focused)) return [];
  return state.selection.ranges.map((range) => [state.doc.lineAt(range.from).number, state.doc.lineAt(range.to).number]);
}
/** Whether any of what's between `from` and `to` is on a line being written in. */
function onLines(state, lines, from, to = from) {
  if (lines.length === 0) return false;
  const first = state.doc.lineAt(from).number;
  const last = to === from ? first : state.doc.lineAt(to).number;
  return lines.some(([a, b]) => a <= last && b >= first);
}
/** Whether the selection touches what's between `from` and `to`, while the page has the keyboard. */
function touched(state, from, to) {
  return state.field(focused) && state.selection.ranges.some((range) => range.from <= to && range.to >= from);
}

/** Its front matter (YAML between two lines of `---` at its start): where it is, or null. It's no Markdown, so it's
 *  drawn as none (Markdown would read its first `---` as a rule, and its last as a heading's underline): faint. */
function frontRange(doc) {
  if (doc.lines < 2 || doc.line(1).text.trim() !== '---') return null;
  for (let n = 2; n <= Math.min(doc.lines, 400); n++) if (doc.line(n).text.trimEnd() === '---') return { from: 0, to: doc.line(n).to };
  return null;
}
const CODE = new Set(['InlineCode', 'CodeText', 'CodeMark', 'FencedCode', 'CodeBlock', 'CodeInfo']);
/** Whether what's at `pos` is code, whose marks are only themselves. */
function inCode(tree, pos) {
  for (let node = tree.resolveInner(pos, 1); node; node = node.parent) if (CODE.has(node.name)) return true;
  return false;
}
/** Whether what's at `pos` is a link's, or its address. */
function inLink(tree, pos) {
  for (let node = tree.resolveInner(pos, 1); node; node = node.parent) if (/^(Link|Image|Autolink|URL|LinkReference)$/.test(node.name)) return true;
  return false;
}

// ---------------------------------------------------------------------------------------------------------------------
// What's drawn in place of what's written.

const MENTION = /^mixer:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const idOf = (href) => MENTION.exec(href)?.[1]?.toLowerCase() ?? null;
const hidden = Decoration.replace({});
const mark = (className, attributes) => Decoration.mark(attributes ? { class: className, attributes } : { class: className });
const lineClass = (className) => Decoration.line({ class: className });

/** A box to tick, for a task's `[ ]`: ticking it writes its `x`. */
class Box extends WidgetType {
  constructor(checked, label) {
    super();
    this.checked = checked;
    this.label = label;
  }
  eq(other) {
    return other.checked === this.checked && other.label === this.label;
  }
  toDOM(view) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-box';
    box.checked = this.checked;
    box.setAttribute('aria-label', this.label || 'Task');
    // Ticked without taking the keyboard, so nothing scrolls, and no line shows its Markdown.
    box.addEventListener('mousedown', (event) => event.preventDefault());
    box.addEventListener('click', (event) => {
      event.preventDefault();
      const at = view.posAtDOM(box);
      const now = view.state.sliceDoc(at + 1, at + 2);
      if (!/[ xX]/.test(now)) return;
      view.dispatch({ changes: { from: at + 1, to: at + 2, insert: now === ' ' ? 'x' : ' ' }, userEvent: 'input.tick' });
    });
    return box;
  }
  ignoreEvent() {
    return true;
  }
}
/** A bullet, for a list's `-`. */
class Bullet extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-bullet';
    dot.textContent = '•';
    return dot;
  }
  ignoreEvent() {
    return false;
  }
}
/** A mention written as its address (`mixer://<id>`), drawn as what it mentions is named. */
class Mention extends WidgetType {
  constructor(id, known) {
    super();
    this.id = id;
    this.known = known;
  }
  eq(other) {
    return other.id === this.id && other.known === this.known;
  }
  toDOM() {
    const known = this.known;
    const span = document.createElement('span');
    span.className = known === 'mix' ? 'cm-plain' : `cm-mention cm-live${known === 'gone' ? ' cm-gone cm-bare' : ''}`;
    span.textContent = known === 'mix' ? `mixer://${this.id}` : known === 'gone' ? 'Deleted object' : known?.name ?? '…';
    if (known !== 'mix') {
      span.dataset.object = this.id;
      span.title = known === 'gone' ? `Deleted: mixer://${this.id}` : 'Open in Mixer';
      span.addEventListener('mousedown', (event) => event.button === 0 && event.preventDefault());
      span.addEventListener('click', () => known !== 'gone' && hooks.open(this.id));
    }
    return span;
  }
  ignoreEvent() {
    return true;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Each line drawn as it reads: what's in sight, as it changes, the caret moves, or the page takes or leaves the keyboard.

/** Decorations, gathered: a replacement never overlapping another. */
class Drawn {
  constructor(doc) {
    this.doc = doc;
    this.ranges = [];
    this.replaced = [];
    this.lines = new Set();
  }
  add(from, to, decoration) {
    if (from > to || (from === to && !decoration.spec.widget)) return;
    if (decoration.spec.widget || decoration === hidden) {
      if (this.replaced.some(([a, b]) => a < to && b > from)) return;
      if (from < to && this.doc.lineAt(from).number !== this.doc.lineAt(to).number) return;
      this.replaced.push([from, to]);
    }
    this.ranges.push(decoration.range(from, to));
  }
  /** A class for the line starting at `at`. */
  line(at, className) {
    const key = `${at} ${className}`;
    if (this.lines.has(key)) return;
    this.lines.add(key);
    this.ranges.push(lineClass(className).range(at));
  }
  set() {
    return Decoration.set(this.ranges, true);
  }
}

function draw(view) {
  const { state } = view;
  const out = new Drawn(state.doc);
  const lines = writtenIn(state);
  const on = (from, to) => onLines(state, lines, from, to);
  const tree = syntaxTree(state);
  const front = frontRange(state.doc);
  const known = state.field(names);
  const doc = state.doc;
  /** The tables in sight, each where it is: their lines are as they're written. */
  const tables = [];
  /** Each line between `from` and `to`, in order: its start, and whether it's the first, and the last. */
  const eachLine = (from, to, each) => {
    for (let n = doc.lineAt(from).number, last = doc.lineAt(to).number; n <= last; n++) each(doc.line(n), n === doc.lineAt(from).number, n === last);
  };

  for (const { from, to } of view.visibleRanges) {
    if (front && from < front.to) eachLine(from, Math.min(front.to, to), (line) => out.line(line.from, 'cm-front-line'));
    tree.iterate({
      from,
      to,
      enter: (node) => (front && node.from < front.to ? node.to > front.to : drawNode(node)),
    });
    // Mentions written as their addresses, which Markdown doesn't read.
    eachLine(from, to, (line) => {
      if ((front && line.from < front.to) || line.length === 0) return;
      if (tables.some(([a, b]) => a <= line.from && line.from <= b)) return;
      drawLine(line);
    });
  }
  return out.set();

  function drawNode(node) {
    const { name } = node;
    switch (name) {
      case 'ATXHeading1': case 'ATXHeading2': case 'ATXHeading3': case 'ATXHeading4': case 'ATXHeading5': case 'ATXHeading6':
        out.line(doc.lineAt(node.from).from, `cm-h cm-h${name.slice(-1)}`);
        return true;
      case 'SetextHeading1': case 'SetextHeading2': {
        const under = node.node.getChild('HeaderMark');
        eachLine(node.from, node.to, (line) => {
          if (under && line.from <= under.from && under.from <= line.to) out.line(line.from, on(line.from) ? 'cm-setext' : 'cm-setext cm-setext-read');
          else out.line(line.from, `cm-h cm-h${name.slice(-1)}`);
        });
        return true;
      }
      case 'HeaderMark': {
        const heading = node.node.parent;
        if (!heading?.name.startsWith('ATX') || on(node.from)) return false;
        if (node.from === heading.from || doc.sliceString(heading.from, node.from).trim() === '') {
          // Its opening marks, and the space after them.
          out.add(node.from, Math.min(heading.to, node.to + (doc.sliceString(node.to, node.to + 1) === ' ' ? 1 : 0)), hidden);
        } else {
          // Its closing marks, and the space before them.
          let start = node.from;
          while (start > heading.from && /[ \t]/.test(doc.sliceString(start - 1, start))) start--;
          out.add(start, node.to, hidden);
        }
        return false;
      }
      case 'Emphasis': out.add(node.from, node.to, mark('cm-em')); return true;
      case 'StrongEmphasis': out.add(node.from, node.to, mark('cm-strong')); return true;
      case 'Strikethrough': out.add(node.from, node.to, mark('cm-strike')); return true;
      case 'EmphasisMark': case 'StrikethroughMark':
        out.add(node.from, node.to, on(node.from) ? mark('cm-marks') : hidden);
        return false;
      case 'InlineCode':
        out.add(node.from, node.to, mark('cm-code'));
        if (!on(node.from)) for (const tick of node.node.getChildren('CodeMark')) out.add(tick.from, tick.to, hidden);
        return false;
      case 'Escape':
        if (!on(node.from)) out.add(node.from, node.from + 1, hidden);
        return false;
      case 'Link': return drawLink(node);
      case 'Autolink': {
        const url = node.node.getChild('URL');
        if (!url) return false;
        const href = doc.sliceString(url.from, url.to);
        const reading = !on(node.from);
        const id = idOf(href);
        if (reading) {
          if (id) {
            out.add(node.from, node.to, Decoration.replace({ widget: new Mention(id, known.get(id)) }));
            return false;
          }
          out.add(node.from, url.from, hidden);
          out.add(url.to, node.to, hidden);
        }
        out.add(url.from, url.to, linkMark(href, reading));
        return false;
      }
      case 'URL': {
        // An address written out (https://…, www.…), a link of its own.
        if (/^(Link|Image|Autolink|LinkReference)$/.test(node.node.parent?.name ?? '')) return false;
        const href = doc.sliceString(node.from, node.to);
        out.add(node.from, node.to, linkMark(/^www\./i.test(href) ? `https://${href}` : href, !on(node.from)));
        return false;
      }
      case 'ListMark': {
        const item = node.node.parent;
        const bulleted = item?.parent?.name === 'BulletList';
        const task = item?.getChild('Task');
        if (on(node.from)) {
          out.add(node.from, node.to, mark('cm-list-mark'));
          return false;
        }
        if (task) out.add(node.from, Math.min(task.from, node.to + 1), hidden);
        else if (bulleted) out.add(node.from, node.to, Decoration.replace({ widget: new Bullet() }));
        else out.add(node.from, node.to, mark('cm-list-mark'));
        return false;
      }
      case 'Task': {
        const marker = node.node.getChild('TaskMarker');
        if (!marker) return true;
        const checked = /[xX]/.test(doc.sliceString(marker.from + 1, marker.to - 1));
        if (!touched(state, marker.from, marker.to)) {
          const label = doc.sliceString(marker.to, node.to).trim();
          out.add(marker.from, marker.to, Decoration.replace({ widget: new Box(checked, label) }));
        }
        if (checked && marker.to < node.to) out.add(marker.to, node.to, mark('cm-done'));
        return true;
      }
      case 'TaskMarker': return false;
      case 'Blockquote':
        // A quote within a quote is drawn as the one it's in.
        for (let up = node.node.parent; up; up = up.parent) if (up.name === 'Blockquote') return true;
        eachLine(node.from, node.to, (line) => out.line(line.from, 'cm-quote'));
        return true;
      case 'QuoteMark': {
        if (on(node.from)) {
          out.add(node.from, node.to, mark('cm-marks'));
          return false;
        }
        out.add(node.from, node.to + (doc.sliceString(node.to, node.to + 1) === ' ' ? 1 : 0), hidden);
        return false;
      }
      case 'FencedCode': {
        const marks = node.node.getChildren('CodeMark');
        const open = doc.lineAt(node.from);
        const close = marks.length > 1 ? doc.lineAt(marks[marks.length - 1].from) : null;
        eachLine(node.from, node.to, (line, isFirst, isLast) => {
          const fence = line.number === open.number || line.number === close?.number;
          let kind = `cm-codeblock${isFirst ? ' cm-block-first' : ''}${isLast ? ' cm-block-last' : ''}`;
          if (fence) {
            if (on(line.from)) kind += ' cm-fence';
            else {
              kind += ' cm-fence cm-fence-read';
              if (line.length) out.add(line.from, line.to, hidden);
            }
          }
          out.line(line.from, kind);
        });
        return false;
      }
      case 'CodeBlock':
        eachLine(node.from, node.to, (line, isFirst, isLast) => out.line(line.from, `cm-codeblock${isFirst ? ' cm-block-first' : ''}${isLast ? ' cm-block-last' : ''}`));
        return false;
      case 'HorizontalRule': {
        const line = doc.lineAt(node.from);
        if (on(line.from)) return false;
        out.line(line.from, 'cm-rule');
        out.add(line.from, line.to, hidden);
        return false;
      }
      case 'Table':
        // As it's written, in code's type, so a table written with its columns lined up shows them so.
        tables.push([node.from, node.to]);
        eachLine(node.from, node.to, (line) => out.line(line.from, 'cm-table-line'));
        return false;
      default:
        return true;
    }
  }

  /** A link (`[words](address)`): its words, opening what it links to; written in, its Markdown, faint, around them.
   *  Brackets with no address after them are only words. */
  function drawLink(node) {
    const marks = node.node.getChildren('LinkMark');
    const url = node.node.getChild('URL');
    if (marks.length < 2 || !url) return true;
    const wordsFrom = marks[0].to;
    const wordsTo = marks[1].from;
    if (wordsFrom >= wordsTo) return true;
    const href = doc.sliceString(url.from, url.to).replace(/^<|>$/g, '');
    const reading = !on(node.from, node.to);
    if (reading) {
      out.add(node.from, wordsFrom, hidden);
      out.add(wordsTo, node.to, hidden);
    } else {
      out.add(node.from, wordsFrom, mark('cm-marks'));
      out.add(wordsTo, node.to, mark('cm-marks cm-url'));
    }
    out.add(wordsFrom, wordsTo, linkMark(href, reading));
    // What's in its words (emphasis, code) is drawn too.
    return true;
  }
  /** A link's words: a link to the web, or a mention of an object (one deleted, struck through; a mix's, plain words). */
  function linkMark(href, reading) {
    const id = idOf(href);
    if (id) {
      const one = known.get(id);
      if (one === 'mix') return mark('cm-plain');
      return mark(`cm-mention${reading && one !== 'gone' ? ' cm-live' : ''}${one === 'gone' ? ' cm-gone' : ''}`, { 'data-object': id, title: one === 'gone' ? `Deleted: ${href}` : 'Open in Mixer' });
    }
    if (/^https?:\/\//i.test(href)) return mark(`cm-link${reading ? ' cm-live' : ''}`, { 'data-href': href, title: href });
    return mark('cm-link cm-dotted', { title: href });
  }
  /** A mention written out (`mixer://<an id>`), as what it mentions is named. */
  function drawLine(line) {
    const reading = !on(line.from);
    for (const found of line.text.matchAll(/\bmixer:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi)) {
      const at = line.from + found.index;
      if (inCode(tree, at) || inLink(tree, at)) continue;
      const id = found[0].slice('mixer://'.length).toLowerCase();
      const end = at + found[0].length;
      if (reading) out.add(at, end, Decoration.replace({ widget: new Mention(id, known.get(id)) }));
      else out.add(at, end, linkMark(found[0], false));
    }
  }
}

const preview = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = draw(view);
    }
    update(update) {
      const named = update.transactions.some((tr) => tr.effects.some((effect) => effect.is(namesSet) || effect.is(focusSet)));
      if (update.docChanged || update.viewportChanged || update.selectionSet || update.focusChanged || named || syntaxTree(update.state) !== syntaxTree(update.startState)) this.decorations = draw(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

// ---------------------------------------------------------------------------------------------------------------------
// Writing: Markdown's keys (a list going on at Enter, its mark taken off at Backspace, Tab nesting an item), bold and
// italics, and what's clicked.

/** Runs a command only on a list's lines: elsewhere, Tab leaves the page, as it does any field. */
const inList = (command) => (view) => {
  const listed = view.state.selection.ranges.every((range) => /^\s*([-*+]|\d+[.)])\s/.test(view.state.doc.lineAt(range.from).text));
  return listed ? command(view) : false;
};
/** Puts marks round what's selected (`**`, bold), or takes them off it; with nothing selected, the caret between them. */
const wrap = (marks) => (view) => {
  const { state } = view;
  const n = marks.length;
  view.dispatch(state.changeByRange((range) => {
    const before = state.sliceDoc(range.from - n, range.from);
    const after = state.sliceDoc(range.to, range.to + n);
    if (before === marks && after === marks) {
      return { changes: [{ from: range.from - n, to: range.from }, { from: range.to, to: range.to + n }], range: { anchor: range.from - n, head: range.to - n } };
    }
    return { changes: [{ from: range.from, insert: marks }, { from: range.to, insert: marks }], range: { anchor: range.from + n, head: range.to + n } };
  }), { userEvent: 'input.format', scrollIntoView: true });
  return true;
};
const keys = Prec.high(keymap.of([
  { key: 'Enter', run: insertNewlineContinueMarkup },
  { key: 'Backspace', run: deleteMarkupBackward },
  { key: 'Tab', run: inList(indentMore) },
  { key: 'Shift-Tab', run: inList(indentLess) },
  { key: 'Mod-b', run: wrap('**') },
  { key: 'Mod-i', run: wrap('*') },
]));

/** Opens a link to the web in a new tab, as the shell opens one clicked in a view. */
function openWeb(href) {
  const anchor = document.createElement('a');
  Object.assign(anchor, { href, target: '_blank', rel: 'noopener noreferrer' });
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
/** A link drawn as its words opens at a click; one written in, at a click with ⌘ (Ctrl off a Mac). */
let pressed = null;
const clicks = EditorView.domEventHandlers({
  mousedown(event) {
    const link = event.target.closest?.('[data-href], [data-object]');
    if (!link || event.button !== 0) return false;
    if (!link.classList.contains('cm-live') && !event.metaKey && !event.ctrlKey) return false;
    event.preventDefault();
    pressed = link.dataset.href ?? link.dataset.object;
    return true;
  },
  click(event) {
    const link = event.target.closest?.('[data-href], [data-object]');
    const was = pressed;
    pressed = null;
    if (!link || was === null || (link.dataset.href ?? link.dataset.object) !== was) return false;
    event.preventDefault();
    if (link.dataset.object) {
      if (!link.classList.contains('cm-gone')) hooks.open(link.dataset.object);
    } else openWeb(link.dataset.href);
    return true;
  },
  // A file dropped on it isn't taken: it holds its text alone.
  drop: (event) => [...(event.dataTransfer?.types ?? [])].includes('Files'),
  dragover: (event) => [...(event.dataTransfer?.types ?? [])].includes('Files'),
});

/** What isn't the text's own: from elsewhere (another window, an agent), never undone here. */
export const remote = Transaction.addToHistory.of(false);

/**
 * Makes the page in `parent`: `changed(update)` hears each change to it, and `open(id)` opens an object it mentions.
 */
export function makePage({ parent, text = '', changed, open }) {
  hooks.open = open;
  return new EditorView({
    parent,
    state: stateOf(text, changed),
  });
}
/** A page's state, its text `text`: a new one forgets what could be undone. */
export function stateOf(text, changed) {
  return EditorState.create({
    doc: text,
    extensions: [
      history(),
      keys,
      keymap.of([...defaultKeymap, ...historyKeymap]),
      markdownLanguage.extension,
      pasteURLAsLink,
      indentUnit.of('    '),
      EditorState.tabSize.of(4),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ spellcheck: 'true', 'aria-label': 'Writing', autocapitalize: 'sentences' }),
      placeholder('Start writing…'),
      focused,
      focusing,
      names,
      preview,
      clicks,
      EditorView.updateListener.of(changed),
    ],
  });
}
/** Whether an update changed the text here (typed, pasted, a box ticked), not from elsewhere. */
export const written = (update) => update.transactions.some((tr) => tr.docChanged && tr.annotation(Transaction.userEvent) !== 'remote');
/** Whether an update ticked a box. */
export const tickedIn = (update) => update.transactions.some((tr) => tr.isUserEvent('input.tick'));
/** Changes the page's text to `text`, from elsewhere: only what differs, so the caret, and what's in sight, stay. */
export function replaceText(view, text) {
  const now = view.state.doc.toString();
  if (now === text) return;
  let start = 0;
  const most = Math.min(now.length, text.length);
  while (start < most && now.charCodeAt(start) === text.charCodeAt(start)) start++;
  let end = 0;
  while (end < most - start && now.charCodeAt(now.length - 1 - end) === text.charCodeAt(text.length - 1 - end)) end++;
  view.dispatch({ changes: { from: start, to: now.length - end, insert: text.slice(start, text.length - end) }, annotations: [remote, Transaction.userEvent.of('remote')] });
}
