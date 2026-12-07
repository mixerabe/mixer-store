// The Doc block's page: a page of blocks, as a Claude doc's is. `/` opens the blocks there are, to turn a line into one
// or put one in, and a bar at the foot of the page does the same; a table, a picture, or a video has a handle (⠿) at
// its side to drag it elsewhere, and a table its rows' and columns' own. What it's made of, and how it's written as
// Markdown, is markdown.js's: this is how it's drawn and written in, on ProseMirror (prosemirror.js).
import {
  EditorState, EditorView, Plugin, PluginKey, TextSelection, NodeSelection, Decoration, DecorationSet, Slice,
  keymap, baseKeymap, chainCommands, toggleMark, setBlockType, wrapIn, lift, history, undo, redo, inputRules, InputRule,
  wrappingInputRule, textblockTypeInputRule, undoInputRule, splitListItem, liftListItem, sinkListItem, wrapInList,
  dropCursor, gapCursor, tableEditing, goToNextCell, addRowAfter, addRowBefore, addColumnAfter, addColumnBefore,
  deleteRow, deleteColumn, deleteTable, CellSelection, TableMap, exitCode,
} from './prosemirror.js';
import { schema, parse, serialize, dateWords, isOwnFile, titleOf, filesOf } from './markdown.js';

const N = schema.nodes;
const M = schema.marks;

/**
 * What the page asks of the view it's in: to open an object mentioned (`open`), or a link to the web (`openWeb`); the
 * address a file of its block's is shown at (`urlOf`); files chosen (`pick`), and sent to be its block's (`upload`);
 * to say what went wrong (`problem`); and the fonts its page is in (`fonts`), and one chosen for it (`setFont`).
 */
const hooks = {
  open: (id) => {},
  openWeb: (href) => {},
  urlOf: (src) => src,
  pick: async () => [],
  upload: async (file) => ({ $file: file.name }),
  problem: (error, what) => {},
  fonts: () => ({ headings: 'serif', text: 'sans' }),
  setFont: (which, font) => {},
};

/**
 * The fonts a page's headings, and its text, may be in, by the id its block keeps (as block.json's options name them),
 * each its name and how it's drawn.
 */
export const FONTS = {
  sans: { label: 'Sans', stack: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif' },
  serif: { label: 'Serif', stack: 'ui-serif, "New York", "Iowan Old Style", Georgia, serif' },
  mono: { label: 'Mono', stack: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  arial: { label: 'Arial', stack: 'Arial, Helvetica, sans-serif' },
  'courier-new': { label: 'Courier New', stack: '"Courier New", Courier, monospace' },
  georgia: { label: 'Georgia', stack: 'Georgia, serif' },
  helvetica: { label: 'Helvetica', stack: 'Helvetica, "Helvetica Neue", Arial, sans-serif' },
  'times-new-roman': { label: 'Times New Roman', stack: '"Times New Roman", Times, serif' },
  verdana: { label: 'Verdana', stack: 'Verdana, Geneva, sans-serif' },
};

// ---------------------------------------------------------------------------------------------------------------------
// The kinds of block there are, as `/`, a block's menu, and the bar offer them.

const svg = (body) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const words = (text) => `<span class="glyph">${text}</span>`;
export const ICONS = {
  text: svg('<path d="M3.5 4h9M8 4v8.5"/>'),
  h1: words('H<sub>1</sub>'),
  h2: words('H<sub>2</sub>'),
  h3: words('H<sub>3</sub>'),
  table: svg('<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M6.5 6.5V13M10 6.5V13"/>'),
  dropdown: svg('<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M6 7l2 2 2-2"/>'),
  bullet: svg('<circle cx="3.5" cy="4.5" r=".6" fill="currentColor"/><circle cx="3.5" cy="8" r=".6" fill="currentColor"/><circle cx="3.5" cy="11.5" r=".6" fill="currentColor"/><path d="M6.5 4.5h7M6.5 8h7M6.5 11.5h7"/>'),
  callout: svg('<circle cx="8" cy="8" r="5.5"/><path d="M8 7.3v3.4"/><circle cx="8" cy="5.2" r=".5" fill="currentColor"/>'),
  check: svg('<path d="M2.5 4.6l1.2 1.2L6 3.4"/><circle cx="4" cy="11" r="1.5"/><path d="M8.5 4.5h5M8.5 11h5"/>'),
  code: svg('<path d="M5.5 4.5L2.5 8l3 3.5M10.5 4.5l3 3.5-3 3.5M9 3.5l-2 9"/>'),
  date: svg('<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/>'),
  divider: svg('<path d="M2.5 8h11"/>'),
  media: svg('<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><circle cx="10.3" cy="6.1" r="1.1"/><path d="M2.8 11.6l3.4-3.4 3 3 1.6-1.6 2.4 2.4"/>'),
  numbered: svg('<path d="M2.6 3.4h1v3M2.4 9.4c.2-.6 1.6-.7 1.6.2 0 .7-1.6 1.2-1.6 2h1.8M6.5 4.5h7M6.5 8h7M6.5 11.5h7"/>'),
  quote: svg('<path d="M3.5 3v10M6.5 5h7M6.5 8h7M6.5 11h5"/>'),
  grip: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="6" cy="3.5" r="1.1"/><circle cx="10" cy="3.5" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12.5" r="1.1"/><circle cx="10" cy="12.5" r="1.1"/></g></svg>',
  plus: svg('<path d="M8 3v10M3 8h10"/>'),
  more: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="8" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="12.5" cy="8" r="1.2"/></g></svg>',
  style: words('T<span class="small">t</span>'),
  copy: svg('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>'),
  trash: svg('<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>'),
  rowAbove: svg('<rect x="2.5" y="8" width="11" height="5" rx="1"/><path d="M8 2.5v4M6 4.5h4"/>'),
  rowBelow: svg('<rect x="2.5" y="3" width="11" height="5" rx="1"/><path d="M8 9.5v4M6 11.5h4"/>'),
  colLeft: svg('<rect x="8" y="2.5" width="5" height="11" rx="1"/><path d="M2.5 8h4M4.5 6v4"/>'),
  colRight: svg('<rect x="3" y="2.5" width="5" height="11" rx="1"/><path d="M9.5 8h4M11.5 6v4"/>'),
  chevron: svg('<path d="M6 4l4 4-4 4"/>'),
  success: svg('<circle cx="8" cy="8" r="5.5"/><path d="M5.6 8.2l1.6 1.6 3.2-3.4"/>'),
  warning: svg('<path d="M8 2.8l5.6 9.7H2.4z"/><path d="M8 6.6v2.9"/><circle cx="8" cy="11.1" r=".45" fill="currentColor"/>'),
  close: svg('<path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/>'),
};
ICONS.toggle = svg('<path d="M2.6 3.6l2 2-2 2M7 5.6h6.5M7 10.4h6.5M7 13h4"/>');

/**
 * Each kind of block: its name, what else it's found by after `/`, and whether it's offered only when it's looked for
 * (`found`). `/` offers the rest in this order, a line after Table.
 */
export const KINDS = [
  { id: 'h1', label: 'Heading 1', also: 'title big h1' },
  { id: 'h2', label: 'Heading 2', also: 'subtitle h2' },
  { id: 'h3', label: 'Heading 3', also: 'small heading h3' },
  { id: 'table', label: 'Table', also: 'grid rows columns cells' },
  { id: 'bullet', label: 'Bulleted list', also: 'unordered list ul' },
  { id: 'callout', label: 'Callout', also: 'note tip info success warning' },
  { id: 'check', label: 'Checklist', also: 'todo task checkbox' },
  { id: 'code', label: 'Code block', also: 'snippet pre' },
  { id: 'date', label: 'Date', also: 'today day calendar' },
  { id: 'divider', label: 'Divider', also: 'rule line separator hr' },
  { id: 'media', label: 'Image or video', also: 'picture photo upload movie camera' },
  { id: 'numbered', label: 'Numbered list', also: 'ordered list ol' },
  { id: 'quote', label: 'Quote', also: 'blockquote citation', found: true },
  { id: 'toggle', label: 'Toggle list', also: 'dropdown details collapse fold expand', found: true },
  { id: 'text', label: 'Text', also: 'paragraph plain', found: true },
];
const kindOf = (id) => KINDS.find((kind) => kind.id === id);
/** The kinds a line can be turned into: those of words. */
const TURNS = ['text', 'h1', 'h2', 'h3', 'bullet', 'numbered', 'check', 'quote', 'callout', 'code', 'toggle'];

const pad = (n) => String(n).padStart(2, '0');
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

// ---------------------------------------------------------------------------------------------------------------------
// Turning a line into a kind of block, and putting a block in.

/** Runs commands one after another, each on the page as the last left it. */
const each = (view, ...commands) => commands.every((command) => command(view.state, view.dispatch, view));

/** Whether the caret is in a list's item, and the list's: its depths from the line's. */
function itemAt($from) {
  return $from.depth >= 2 && $from.node(-1).type === N.list_item ? { item: $from.node(-1), at: $from.before(-1), list: $from.node(-2), listAt: $from.before(-2) } : null;
}
/** Takes the line the caret's in out of the lists it's in. */
function unlist(view) {
  for (let tries = 0; tries < 8 && itemAt(view.state.selection.$from); tries++) if (!liftListItem(N.list_item)(view.state, view.dispatch)) break;
}

/** Turns the line the caret's in into a kind of block (`id`, one of `TURNS`). */
export function turnInto(view, id) {
  const { $from } = view.state.selection;
  const line = $from.parent;
  if (!line.isTextblock || line.type === N.summary) return false;
  const kinds = { text: [N.paragraph], h1: [N.heading, { level: 1 }], h2: [N.heading, { level: 2 }], h3: [N.heading, { level: 3 }], code: [N.code_block] };
  if (kinds[id]) {
    const [type, attrs] = kinds[id];
    unlist(view);
    return setBlockType(type, attrs)(view.state, view.dispatch);
  }
  if (id === 'bullet' || id === 'numbered' || id === 'check') {
    const listed = itemAt($from);
    const type = id === 'numbered' ? N.ordered_list : N.bullet_list;
    if (listed) {
      const tr = view.state.tr;
      if (listed.list.type !== type) tr.setNodeMarkup(listed.listAt, type, type === N.ordered_list ? { order: 1, tight: listed.list.attrs.tight } : { tight: listed.list.attrs.tight });
      tr.setNodeMarkup(listed.at, null, { checked: id === 'check' ? listed.item.attrs.checked ?? false : null });
      view.dispatch(tr);
      return true;
    }
    if (line.type !== N.paragraph && !setBlockType(N.paragraph)(view.state, view.dispatch)) return false;
    if (!wrapInList(type)(view.state, view.dispatch)) return false;
    if (id === 'check') view.dispatch(view.state.tr.setNodeMarkup(view.state.selection.$from.before(-1), null, { checked: false }));
    return true;
  }
  if (id === 'quote' || id === 'callout') {
    if (line.type !== N.paragraph && !setBlockType(N.paragraph)(view.state, view.dispatch)) return false;
    return wrapIn(id === 'quote' ? N.blockquote : N.callout)(view.state, view.dispatch);
  }
  if (id === 'toggle') {
    unlist(view);
    const { $from: at } = view.state.selection;
    const now = at.parent;
    const words = now.type.spec.code ? (now.textContent ? [schema.text(now.textContent)] : []) : now.content;
    const details = N.details.create({ open: true }, [N.summary.create(null, words), N.paragraph.create()]);
    const from = at.before();
    const tr = view.state.tr.replaceWith(from, from + now.nodeSize, details);
    tr.setSelection(TextSelection.create(tr.doc, from + 2 + details.firstChild.content.size));
    view.dispatch(tr.scrollIntoView());
    return true;
  }
  return false;
}

/** A new table: a row of headings and two rows, three columns. */
function newTable() {
  const row = (type) => N.table_row.create(null, [type.createAndFill(), type.createAndFill(), type.createAndFill()]);
  return N.table.create(null, [row(N.table_header), row(N.table_cell), row(N.table_cell)]);
}

/**
 * Puts blocks in where the caret is: in place of the line it's on, empty, or after the block it's in; then the caret in
 * the first (`inside`), or on a line after them, a new one if there's none.
 */
function putBlocks(view, blocks, { inside = false } = {}) {
  const { state } = view;
  const { $from } = state.selection;
  const tr = state.tr;
  let at;
  const line = $from.parent;
  const empty = line.type === N.paragraph && line.content.size === 0 && $from.depth >= 1;
  const top = $from.depth >= 1 ? $from.before(1) : $from.pos;
  if (empty && $from.depth === 1) {
    at = $from.before();
    tr.replaceWith(at, $from.after(), blocks);
  } else {
    at = $from.depth >= 1 ? $from.after(1) : $from.pos;
    if (empty) at = top + state.doc.nodeAt(top).nodeSize;
    tr.insert(at, blocks);
  }
  const size = blocks.reduce((sum, block) => sum + block.nodeSize, 0);
  let after = at + size;
  if (inside) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1)));
    if (after >= tr.doc.content.size) tr.insert(after, N.paragraph.create());
  } else {
    const next = tr.doc.resolve(after).nodeAfter;
    if (!next || !next.isTextblock) tr.insert(after, N.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  }
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

/** Puts in a kind of block that isn't a line (`id`: table, divider, date, media). */
export function putIn(view, id) {
  if (id === 'table') putBlocks(view, [newTable()], { inside: true });
  else if (id === 'divider') putBlocks(view, [N.horizontal_rule.create()]);
  else if (id === 'date') {
    // Today's, then the calendar, to choose another.
    const at = view.state.selection.from;
    const tr = view.state.tr.replaceSelectionWith(N.date.create({ date: today() }), false);
    view.dispatch(tr.insertText(' ').scrollIntoView());
    view.focus();
    const placed = tr.mapping.map(at, -1);
    if (view.state.doc.nodeAt(placed)?.type === N.date) openCalendar(view, placed);
  } else if (id === 'media') {
    const mark = view.state.selection.getBookmark();
    hooks.pick().then((files) => files.length && addFiles(view, files, mark), (error) => hooks.problem(error, 'Couldn’t choose a file'));
  } else return false;
  return true;
}

/** Turns the line into a kind of block, or puts one in, as `/`, the bar, or a block's menu asks. */
export function choose(view, id) {
  view.focus();
  return TURNS.includes(id) ? turnInto(view, id) : putIn(view, id);
}

const MEDIA = /^(image|video)\//;
const isMedia = (file) => MEDIA.test(file.type) || /\.(png|jpe?g|gif|webp|avif|svg|heic|mp4|m4v|mov|webm|ogv)$/i.test(file.name);
const isVideo = (src) => /\.(mp4|m4v|mov|webm|ogv)(\?.*)?$/i.test(src);

/** Sends pictures and videos to be its block's, then puts each in, on a line of its own, where the caret was (`mark`). */
export async function addFiles(view, files, mark = view.state.selection.getBookmark()) {
  const media = files.filter(isMedia);
  if (media.length < files.length) hooks.problem(`It holds pictures and videos alone: ${files.filter((file) => !isMedia(file)).map((file) => file.name).join(', ')} left out`);
  const lines = [];
  for (const file of media) {
    try {
      const sent = await hooks.upload(file);
      lines.push(N.paragraph.create(null, [N.image.create({ src: sent.$file, alt: '' })]));
    } catch (error) {
      hooks.problem(error, `Couldn’t add ${file.name}`);
    }
  }
  if (lines.length === 0) return;
  view.dispatch(view.state.tr.setSelection(mark.resolve(view.state.doc)));
  putBlocks(view, lines);
  hooks.saveNow?.();
}

// ---------------------------------------------------------------------------------------------------------------------
// A menu, for one thing at a time: `/`'s, a block's, a table's, or the bar's.

/**
 * `items`: each `{ id, label, icon, run, active }`, `{ line: true }` between groups, `{ heading }` above one. An item may
 * say its value (`hint`), be drawn in a font (`font`), or open more beside it (`items`, a function giving them), as it's
 * pointed at, chosen, or on →.
 */
class Menu {
  constructor(parent = null) {
    this.parent = parent;
    this.sub = null;
    this.subOf = null;
    this.dom = document.createElement('div');
    this.dom.className = 'menu';
    this.dom.setAttribute('role', 'menu');
    this.dom.hidden = true;
    this.items = [];
    this.index = 0;
    this.onClose = null;
    document.body.append(this.dom);
    this.dom.addEventListener('mousedown', (event) => event.preventDefault());
    addEventListener('mousedown', (event) => {
      if (this.dom.hidden || this.dom.contains(event.target) || event.target.closest?.('[data-menu-opener]')) return;
      if (this.sub?.dom.contains(event.target) || this.parent?.dom.contains(event.target)) return;
      this.close();
    }, true);
    addEventListener('keydown', (event) => {
      if (this.dom.hidden || this.typed || this.sub?.open) return;
      if (!['Escape', 'ArrowDown', 'ArrowUp', 'Enter', 'ArrowRight', 'ArrowLeft'].includes(event.key)) return;
      const item = this.items[this.index];
      if (event.key === 'ArrowRight' && !item?.items) return;
      if (event.key === 'ArrowLeft' && !this.parent) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape' || event.key === 'ArrowLeft') this.close();
      else if (event.key === 'Enter' || event.key === 'ArrowRight') this.pick();
      else this.move(event.key === 'ArrowDown' ? 1 : -1);
    }, true);
    addEventListener('scroll', () => !this.typed && this.close(), true);
  }
  get open() {
    return !this.dom.hidden;
  }
  /** Shows `items` by `rect` (below it, or above when there's no room): `typed`, its keys are the page's to send. */
  show(items, rect, { typed = false, onClose = null, above = false, beside = false } = {}) {
    this.sub?.close();
    if (this.open && this.onClose && this.onClose !== onClose) this.onClose();
    this.typed = typed;
    this.onClose = onClose;
    this.items = items.filter((item) => item.run);
    this.index = Math.max(0, this.items.findIndex((item) => item.active));
    this.dom.replaceChildren(
      ...items.map((item) => {
        if (item.line) return Object.assign(document.createElement('hr'), { className: 'menu-line' });
        if (item.heading) return Object.assign(document.createElement('div'), { className: 'menu-heading', textContent: item.heading });
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `menu-item${item.danger ? ' danger' : ''}`;
        button.setAttribute('role', 'menuitem');
        button.innerHTML =
          (item.icon === undefined ? '' : `<span class="menu-icon">${item.icon ?? ''}</span>`) +
          '<span class="menu-label"></span>' +
          (item.hint ? '<span class="menu-hint"></span>' : '') +
          (item.items ? '<span class="menu-more">›</span>' : item.active ? '<span class="menu-tick">✓</span>' : '');
        button.querySelector('.menu-label').textContent = item.label;
        if (item.hint) button.querySelector('.menu-hint').textContent = item.hint;
        if (item.font) button.querySelector('.menu-label').style.fontFamily = item.font;
        button.addEventListener('mousemove', () => this.highlight(this.items.indexOf(item), true));
        button.addEventListener('click', () => {
          this.highlight(this.items.indexOf(item));
          this.pick();
        });
        item.button = button;
        return button;
      }),
    );
    this.dom.hidden = false;
    if (beside) this.beside(rect);
    else this.place(rect, above);
    this.highlight(this.index);
  }
  /** Puts it beside `rect`, at its right, or its left with no room there, going up from it with no room below. */
  beside(rect) {
    this.dom.style.maxHeight = '';
    const box = this.dom.getBoundingClientRect();
    const left = rect.right + 6 + box.width <= innerWidth - 8 ? rect.right + 6 : Math.max(8, rect.left - box.width - 6);
    const top = rect.top - 5 + box.height <= innerHeight - 8 ? rect.top - 5 : Math.max(8, rect.bottom + 5 - box.height);
    Object.assign(this.dom.style, { top: `${top}px`, left: `${left}px` });
  }
  /** Opens what `item` opens, beside it. */
  openSub(item) {
    this.sub ??= new Menu(this);
    if (this.sub.open && this.subOf === item) return;
    this.subOf = item;
    this.sub.show(item.items(), item.button.getBoundingClientRect(), { beside: true });
  }
  /** Puts it below `rect`, or above it (`above`, or with more room there), never over it: as tall as there's room for. */
  place(rect, above = false) {
    this.dom.style.maxHeight = '';
    const tallest = this.dom.getBoundingClientRect().height;
    const below = innerHeight - rect.bottom - 14;
    const over = rect.top - 14;
    const up = above ? over >= Math.min(tallest, 160) || over > below : below < tallest && over > below;
    const height = Math.min(tallest, up ? over : below);
    this.dom.style.maxHeight = `${Math.max(80, height)}px`;
    const box = this.dom.getBoundingClientRect();
    const top = up ? rect.top - box.height - 6 : rect.bottom + 6;
    const left = Math.max(8, Math.min(rect.left, innerWidth - box.width - 8));
    Object.assign(this.dom.style, { top: `${Math.max(8, top)}px`, left: `${left}px` });
  }
  /** Marks the item at `index`; `pointed` at, what it opens is opened, and what another opened closed. */
  highlight(index, pointed = false) {
    if (this.items.length === 0) return;
    this.index = (index + this.items.length) % this.items.length;
    this.items.forEach((item, i) => item.button.classList.toggle('current', i === this.index));
    this.items[this.index].button.scrollIntoView({ block: 'nearest' });
    if (!pointed) return;
    if (this.items[this.index].items) this.openSub(this.items[this.index]);
    else this.sub?.close();
  }
  move(by) {
    this.highlight(this.index + by);
  }
  pick() {
    const item = this.items[this.index];
    if (!item) return false;
    if (item.items) {
      this.openSub(item);
      return true;
    }
    this.close();
    this.parent?.close();
    item.run();
    return true;
  }
  close() {
    if (this.dom.hidden) return;
    this.sub?.close();
    this.dom.hidden = true;
    const onClose = this.onClose;
    this.onClose = null;
    onClose?.();
  }
}
let menuOne = null;
const menu = () => (menuOne ??= new Menu());

/** The kinds of block, as a menu's items, each doing `run(id)`. */
const kindItems = (ids, run, active = null) => ids.map((id) => ({ id, label: kindOf(id).label, icon: ICONS[id], run: () => run(id), active: id === active }));

// ---------------------------------------------------------------------------------------------------------------------
// `/`: typed at a line's start, or after a space, it opens the blocks there are; what's typed after it finds one.

const slashKey = new PluginKey('slash');
const slash = new Plugin({
  key: slashKey,
  state: {
    init: () => null,
    apply(tr, was, _, now) {
      const said = tr.getMeta(slashKey);
      if (said !== undefined) return said;
      if (!was) return null;
      const from = tr.mapping.map(was.from);
      const { $from, empty } = now.selection;
      if (!empty || $from.pos <= from || now.doc.resolve(from).start() !== $from.start()) return null;
      const typed = now.doc.textBetween(from, $from.pos, '\n', '\n');
      if (!typed.startsWith('/') || /\n|\s\s/.test(typed) || typed.length > 40) return null;
      return { from, query: typed.slice(1) };
    },
  },
  props: {
    handleTextInput(view, from, to, text) {
      if (text !== '/' || slashKey.getState(view.state)) return false;
      const $at = view.state.doc.resolve(from);
      if (!$at.parent.isTextblock || $at.parent.type.spec.code) return false;
      const before = $at.parent.textBetween(0, $at.parentOffset, '\n', '\n');
      if (before !== '' && !/\s$/.test(before)) return false;
      view.dispatch(view.state.tr.insertText('/', from, to).setMeta(slashKey, { from, query: '' }));
      return true;
    },
    handleKeyDown(view, event) {
      if (!slashKey.getState(view.state) || !menu().open) return false;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') menu().move(event.key === 'ArrowDown' ? 1 : -1);
      else if (event.key === 'Enter' || event.key === 'Tab') {
        if (!menu().pick()) return false;
      } else if (event.key === 'Escape') view.dispatch(view.state.tr.setMeta(slashKey, null));
      else return false;
      return true;
    },
  },
  view: () => ({
    // Closed otherwise than by what's typed (a click elsewhere, a scroll): `/` is words again.
    onClose: null,
    update(view) {
      this.onClose ??= () => slashKey.getState(view.state) && view.dispatch(view.state.tr.setMeta(slashKey, null));
      const now = slashKey.getState(view.state);
      if (!now) {
        if (menu().open && menu().typed) menu().close();
        return;
      }
      const query = now.query.toLowerCase().trim();
      const matches = (kind) => `${kind.label} ${kind.also}`.toLowerCase().split(/\s+/).some((word) => word.startsWith(query)) || kind.label.toLowerCase().includes(query);
      const found = query ? KINDS.filter(matches) : KINDS.filter((kind) => !kind.found);
      if (found.length === 0) {
        // Nothing's found by what's typed: the menu goes, and what's typed stays words.
        if (menu().open && menu().typed) {
          menu().onClose = null;
          menu().close();
        }
        return;
      }
      const from = now.from;
      const run = (id) => {
        view.dispatch(view.state.tr.delete(from, Math.max(from, view.state.selection.from)).setMeta(slashKey, null));
        choose(view, id);
      };
      const at = view.coordsAtPos(now.from);
      const items = found.map((kind) => ({ id: kind.id, label: kind.label, icon: ICONS[kind.id], run: () => run(kind.id) }));
      // All of them, a line after the first group's.
      if (!query) items.splice(items.findIndex((item) => item.id === 'table') + 1, 0, { line: true });
      menu().show(items, { left: at.left, right: at.right, top: at.top, bottom: at.bottom }, {
        typed: true,
        onClose: this.onClose,
      });
    },
    destroy() {},
  }),
});

// ---------------------------------------------------------------------------------------------------------------------
// The handle (⠿) of a table, a picture, or a video: at its side as the pointer's on it, to drag it elsewhere on the
// page, or, clicked, to choose it whole (then copied, cut, or deleted as anything chosen is).

/** Whether a block of the page is one a handle moves: a table, or a line holding a picture or video alone. */
const movable = (node) => node.type === N.table || (node.type === N.paragraph && node.childCount === 1 && node.firstChild.type === N.image);

class Grip {
  constructor(view) {
    this.view = view;
    this.box = view.dom.parentElement;
    this.at = null;
    this.grip = document.createElement('button');
    this.grip.type = 'button';
    this.grip.className = 'handle';
    this.grip.title = 'Drag to move, click to choose';
    this.grip.innerHTML = ICONS.grip;
    this.grip.draggable = true;
    this.box.append(this.grip);
    this.onMove = (event) => this.follow(event);
    this.onLeave = (event) => !this.box.contains(event.relatedTarget) && this.hide();
    this.box.addEventListener('mousemove', this.onMove);
    this.box.addEventListener('mouseleave', this.onLeave);
    this.grip.addEventListener('dragstart', (event) => this.drag(event));
    this.grip.addEventListener('dragend', () => this.hide());
    this.grip.addEventListener('click', () => this.choose());
    this.hide();
  }
  hide() {
    this.grip.hidden = true;
    this.at = null;
  }
  /** The block of the page at a height on it: where it is, and its node. */
  blockAt(y) {
    const { view } = this;
    const box = view.dom.getBoundingClientRect();
    const hit = view.posAtCoords({ left: box.left + Math.min(box.width / 2, 240), top: y }) ?? view.posAtCoords({ left: box.left + 2, top: y });
    if (!hit) return null;
    const { doc } = view.state;
    const inside = hit.inside >= 0 ? hit.inside : hit.pos;
    const $at = doc.resolve(Math.min(inside, doc.content.size));
    if ($at.depth >= 1) return { pos: $at.before(1), node: $at.node(1) };
    const node = doc.nodeAt(inside);
    return node ? { pos: inside, node } : null;
  }
  follow(event) {
    // Held where it is while a button's down: dragged from it, it's to be there as the drag starts.
    if (event.buttons !== 0 || event.target === this.grip || this.grip.contains(event.target)) return;
    const found = this.blockAt(event.clientY);
    const dom = found && movable(found.node) ? this.view.nodeDOM(found.pos) : null;
    if (!(dom instanceof HTMLElement)) return this.hide();
    this.at = found;
    const box = this.box.getBoundingClientRect();
    // Beside a table's first row, or a picture's top.
    const shown = found.node.type === N.table ? dom.querySelector('table') : dom.querySelector('.media') ?? dom;
    const first = found.node.type === N.table ? shown?.querySelector('tr') : null;
    if (!shown) return this.hide();
    const rect = shown.getBoundingClientRect();
    const row = first?.getBoundingClientRect();
    const top = row ? (row.top + row.bottom) / 2 - 12 : rect.top + 2;
    Object.assign(this.grip.style, { left: `${rect.left - box.left - 28}px`, top: `${top - box.top}px` });
    this.grip.hidden = false;
  }
  choose() {
    const { view, at } = this;
    if (!at) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, at.pos)));
    view.focus();
  }
  drag(event) {
    const { view, at } = this;
    if (!at) return event.preventDefault();
    const selection = NodeSelection.create(view.state.doc, at.pos);
    view.dispatch(view.state.tr.setSelection(selection));
    const slice = selection.content();
    view.dragging = { slice, move: true, node: selection };
    event.dataTransfer.effectAllowed = 'copyMove';
    event.dataTransfer.setData('text/plain', view.state.doc.textBetween(selection.from, selection.to, '\n\n'));
    const dom = view.nodeDOM(at.pos);
    if (dom instanceof HTMLElement) event.dataTransfer.setDragImage(dom, 0, 0);
  }
  update() {
    if (this.at && this.at.pos > this.view.state.doc.content.size) this.hide();
  }
  destroy() {
    this.grip.remove();
    this.box.removeEventListener('mousemove', this.onMove);
    this.box.removeEventListener('mouseleave', this.onLeave);
  }
}
const grip = new Plugin({ view: (view) => new Grip(view) });

// ---------------------------------------------------------------------------------------------------------------------
// A table's own controls, as the pointer's on it: above the column it's on, and beside the row, a handle opening their
// menu (put one in before or after it, delete it); after its last column, and below its last row, a bar adding one;
// and ⋯ at its corner, to delete it.

class TableControls {
  constructor(view) {
    this.view = view;
    this.box = view.dom.parentElement;
    this.at = null;
    this.more = this.button('table-more', ICONS.more, 'More', () => this.openMore());
    this.column = this.button('table-pill column', '', 'Column', () => this.openColumn());
    this.row = this.button('table-pill row', '', 'Row', () => this.openRow());
    this.addColumn = this.button('table-add column', ICONS.plus, 'Add a column', () => this.add('column'));
    this.addRow = this.button('table-add row', ICONS.plus, 'Add a row', () => this.add('row'));
    this.all = [this.more, this.column, this.row, this.addColumn, this.addRow];
    this.onMove = (event) => this.follow(event);
    this.onLeave = (event) => !this.box.contains(event.relatedTarget) && !menu().open && this.hide();
    this.box.addEventListener('mousemove', this.onMove);
    this.box.addEventListener('mouseleave', this.onLeave);
    this.hide();
  }
  button(className, icon, title, act) {
    const one = document.createElement('button');
    one.type = 'button';
    one.className = className;
    one.title = title;
    one.setAttribute('aria-label', title);
    one.innerHTML = icon;
    one.dataset.menuOpener = '';
    one.addEventListener('mousedown', (event) => event.preventDefault());
    one.addEventListener('click', act);
    this.box.append(one);
    return one;
  }
  hide() {
    for (const one of this.all) one.hidden = true;
    this.at = null;
  }
  /** The pointer on a table's cell: the table's place, and the cell's row and column. */
  follow(event) {
    if (event.buttons !== 0 || this.all.some((one) => one.contains(event.target)) || menu().open) return;
    const cell = event.target.closest?.('td, th');
    const table = cell?.closest('table');
    if (!cell || !table || !this.view.dom.contains(table)) {
      // Off it, but by it (on the way to its controls): they stay.
      if (this.at && this.near(event)) return;
      return this.hide();
    }
    const $cell = this.view.state.doc.resolve(this.view.posAtDOM(cell, 0));
    let pos = null;
    for (let depth = $cell.depth; depth >= 1; depth--) if ($cell.node(depth).type === N.table) pos = $cell.before(depth);
    if (pos === null) return this.hide();
    this.at = { pos, table, row: cell.parentElement.rowIndex, column: cell.cellIndex };
    this.place();
  }
  near(event) {
    const rect = this.at.table.getBoundingClientRect();
    return event.clientX > rect.left - 40 && event.clientX < rect.right + 72 && event.clientY > rect.top - 24 && event.clientY < rect.bottom + 32;
  }
  place() {
    const { table, row, column } = this.at;
    const box = this.box.getBoundingClientRect();
    const rect = table.getBoundingClientRect();
    const rows = table.rows;
    const cell = rows[row]?.cells[column];
    if (!cell) return this.hide();
    const cellRect = cell.getBoundingClientRect();
    const rowRect = rows[row].getBoundingClientRect();
    const x = (value) => `${value - box.left}px`;
    const y = (value) => `${value - box.top}px`;
    Object.assign(this.column.style, { left: x((cellRect.left + cellRect.right) / 2 - 12), top: y(rect.top - 5) });
    Object.assign(this.row.style, { left: x(rect.left - 5), top: y((rowRect.top + rowRect.bottom) / 2 - 12) });
    Object.assign(this.addColumn.style, { left: x(rect.right + 4), top: y(rect.top), height: `${rect.height}px` });
    Object.assign(this.addRow.style, { left: x(rect.left), top: y(rect.bottom + 4), width: `${rect.width}px` });
    Object.assign(this.more.style, { left: x(rect.right + 30), top: y(rect.top) });
    const last = rows[row].cells.length - 1;
    this.column.hidden = this.row.hidden = this.more.hidden = false;
    this.addColumn.hidden = column !== last;
    this.addRow.hidden = row !== rows.length - 1;
  }
  /** Where the cell at a row and a column of the table is. */
  cellAt(row, column) {
    const table = this.view.state.doc.nodeAt(this.at.pos);
    const map = TableMap.get(table);
    return this.at.pos + 1 + map.map[Math.min(row, map.height - 1) * map.width + Math.min(column, map.width - 1)];
  }
  /**
   * Chooses the row or column the pointer's on (`whole`), or puts the caret in its cell; then `command`; then the caret
   * in the cell at `then` (a row and a column), one it made.
   */
  run(command, whole = null, then = null) {
    const { view } = this;
    const { row, column } = this.at;
    const $cell = view.state.doc.resolve(this.cellAt(row, column));
    const selection = whole === 'row' ? CellSelection.rowSelection($cell) : whole === 'column' ? CellSelection.colSelection($cell) : TextSelection.near(view.state.doc.resolve($cell.pos + 1));
    view.dispatch(view.state.tr.setSelection(selection));
    if (command) command(view.state, view.dispatch);
    if (then && view.state.doc.nodeAt(this.at.pos)?.type === N.table) {
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(this.cellAt(then.row, then.column) + 1))));
    }
    view.focus();
  }
  openColumn() {
    if (!this.at) return;
    this.run(null, 'column');
    menu().show([
      { label: 'Insert column left', icon: ICONS.colLeft, run: () => this.run(addColumnBefore, null, { row: this.at.row, column: this.at.column }) },
      { label: 'Insert column right', icon: ICONS.colRight, run: () => this.run(addColumnAfter, null, { row: this.at.row, column: this.at.column + 1 }) },
      { label: 'Delete column', icon: ICONS.trash, run: () => this.run(deleteColumn, 'column') },
    ], this.column.getBoundingClientRect());
  }
  openRow() {
    if (!this.at) return;
    this.run(null, 'row');
    menu().show([
      { label: 'Insert row above', icon: ICONS.rowAbove, run: () => this.run(addRowBefore, null, { row: this.at.row, column: this.at.column }) },
      { label: 'Insert row below', icon: ICONS.rowBelow, run: () => this.run(addRowAfter, null, { row: this.at.row + 1, column: this.at.column }) },
      { label: 'Delete row', icon: ICONS.trash, run: () => this.run(deleteRow, 'row') },
    ], this.row.getBoundingClientRect());
  }
  openMore() {
    if (!this.at) return;
    menu().show([{ label: 'Delete table', icon: ICONS.trash, danger: true, run: () => this.run(deleteTable) }], this.more.getBoundingClientRect());
  }
  /** A column after the last, or a row below the last; the caret in its first cell. */
  add(what) {
    if (!this.at) return;
    const { view } = this;
    const table = view.state.doc.nodeAt(this.at.pos);
    const map = TableMap.get(table);
    this.at = { ...this.at, row: what === 'row' ? map.height - 1 : 0, column: what === 'column' ? map.width - 1 : 0 };
    this.run(what === 'row' ? addRowAfter : addColumnAfter, null, what === 'row' ? { row: map.height, column: 0 } : { row: 0, column: map.width });
  }
  update(view, before) {
    if (this.at && !view.state.doc.eq(before.doc)) {
      // Changed: where its controls are is found again from its table, as it's drawn now.
      const table = view.nodeDOM(this.at.pos)?.querySelector?.('table');
      if (!table || view.state.doc.nodeAt(this.at.pos)?.type !== N.table) return this.hide();
      const rows = table.rows;
      this.at = { ...this.at, table, row: Math.min(this.at.row, rows.length - 1), column: Math.min(this.at.column, (rows[0]?.cells.length ?? 1) - 1) };
      this.place();
    }
  }
  destroy() {
    for (const one of this.all) one.remove();
    this.box.removeEventListener('mousemove', this.onMove);
    this.box.removeEventListener('mouseleave', this.onLeave);
  }
}
const tableControls = new Plugin({ view: (view) => new TableControls(view) });

// ---------------------------------------------------------------------------------------------------------------------
// How blocks are drawn that are more than their HTML: a checklist's boxes, a callout's icon, a toggle's arrow,
// pictures and videos, dates, and tables that scroll sideways.

/** A list's item: a checklist's, with its box, ticked or not. */
class ItemView {
  constructor(node, view, getPos) {
    this.view = view;
    this.getPos = getPos;
    this.dom = document.createElement('li');
    this.contentDOM = document.createElement('div');
    this.contentDOM.className = 'item';
    this.dom.append(this.contentDOM);
    this.box = null;
    this.draw(node);
  }
  draw(node) {
    this.node = node;
    const task = node.attrs.checked !== null;
    this.dom.classList.toggle('task', task);
    this.dom.classList.toggle('done', node.attrs.checked === true);
    if (task && !this.box) {
      this.box = document.createElement('span');
      this.box.className = 'tick';
      this.box.contentEditable = 'false';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', 'Done');
      input.addEventListener('mousedown', (event) => event.preventDefault());
      // Ticked as the browser ticks it (a click cancelled, it would untick it again once it's drawn ticked).
      input.addEventListener('change', () => {
        const pos = this.getPos();
        const now = this.view.state.doc.nodeAt(pos);
        if (now) this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, null, { ...now.attrs, checked: input.checked }).setMeta('tick', true));
      });
      this.box.append(input);
      this.dom.prepend(this.box);
    } else if (!task && this.box) {
      this.box.remove();
      this.box = null;
    }
    if (this.box) this.box.firstChild.checked = node.attrs.checked === true;
  }
  update(node) {
    if (node.type !== this.node.type) return false;
    this.draw(node);
    return true;
  }
  stopEvent(event) {
    return Boolean(this.box?.contains(event.target));
  }
  ignoreMutation(mutation) {
    return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target);
  }
}

/** A callout's kinds, as it's chosen: each as GitHub writes it, those it writes otherwise drawn as the nearest. */
const CALLOUTS = [
  { kind: 'note', label: 'Info', icon: ICONS.callout },
  { kind: 'tip', label: 'Success', icon: ICONS.success },
  { kind: 'warning', label: 'Warning', icon: ICONS.warning },
];
const toneOf = (kind) => ({ tip: 'tip', warning: 'warning', caution: 'warning' })[String(kind).toLowerCase()] ?? 'note';

/** A callout: its icon, clicked, choosing its kind; what it says; and ×, deleting it. */
class CalloutView {
  constructor(node, view, getPos) {
    this.view = view;
    this.getPos = getPos;
    this.dom = document.createElement('div');
    this.dom.className = 'callout';
    this.icon = document.createElement('span');
    this.icon.className = 'callout-icon';
    this.icon.contentEditable = 'false';
    this.icon.title = 'Its kind';
    this.icon.dataset.menuOpener = '';
    this.icon.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const now = view.state.doc.nodeAt(getPos());
      menu().show(CALLOUTS.map((one) => ({ label: one.label, icon: one.icon, active: toneOf(now.attrs.kind) === one.kind, run: () => this.kind(one.kind) })), this.icon.getBoundingClientRect());
    });
    this.close = document.createElement('button');
    this.close.type = 'button';
    this.close.className = 'callout-close';
    this.close.contentEditable = 'false';
    this.close.title = 'Delete callout';
    this.close.innerHTML = ICONS.close;
    this.close.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const pos = getPos();
      const now = view.state.doc.nodeAt(pos);
      if (now) view.dispatch(view.state.tr.delete(pos, pos + now.nodeSize).scrollIntoView());
      view.focus();
    });
    this.contentDOM = document.createElement('div');
    this.contentDOM.className = 'callout-body';
    this.dom.append(this.icon, this.contentDOM, this.close);
    this.draw(node);
  }
  kind(kind) {
    const pos = this.getPos();
    const now = this.view.state.doc.nodeAt(pos);
    if (now && toneOf(now.attrs.kind) !== kind) this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, null, { ...now.attrs, kind }));
    this.view.focus();
  }
  draw(node) {
    this.node = node;
    const tone = toneOf(node.attrs.kind);
    this.dom.dataset.kind = tone;
    this.icon.innerHTML = CALLOUTS.find((one) => one.kind === tone).icon;
  }
  update(node) {
    if (node.type !== this.node.type) return false;
    this.draw(node);
    return true;
  }
  stopEvent(event) {
    return this.icon.contains(event.target) || this.close.contains(event.target);
  }
  ignoreMutation(mutation) {
    return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target);
  }
}

/** The languages code is said to be in, as its fence says each (`auto`, none). */
const LANGUAGES = [
  ['', 'auto'], ['text', 'Plain text'], ['bash', 'Bash'], ['css', 'CSS'], ['html', 'HTML'], ['javascript', 'JavaScript'],
  ['json', 'JSON'], ['markdown', 'Markdown'], ['python', 'Python'], ['sql', 'SQL'], ['swift', 'Swift'],
  ['typescript', 'TypeScript'], ['yaml', 'YAML'],
];
const languageName = (language) => LANGUAGES.find(([id]) => id === language.toLowerCase())?.[1] ?? language;

/** Copies `text`, as the browser lets a frame: by the clipboard's API, or else as a selection copied. */
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text });
    Object.assign(area.style, { position: 'fixed', opacity: '0', top: '0' });
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

/** A code block: its language, its code, a button copying it, and ⋯ (copy it, set its language, delete it). */
class CodeView {
  constructor(node, view, getPos) {
    this.view = view;
    this.getPos = getPos;
    this.dom = document.createElement('div');
    this.dom.className = 'code';
    this.head = document.createElement('div');
    this.head.className = 'code-head';
    this.head.contentEditable = 'false';
    this.language = this.button('code-language', '', 'Set language', () => this.languages(this.language));
    this.copy = this.button('code-copy', ICONS.copy, 'Copy code', () => copy(this.node.textContent));
    this.head.append(this.language, this.copy);
    this.more = this.button('code-more', ICONS.more, 'More', () => menu().show([
      { label: 'Copy code', icon: ICONS.copy, run: () => copy(this.node.textContent) },
      { label: 'Set language', icon: ICONS.code, run: () => this.languages(this.language) },
      { line: true },
      { label: 'Delete code block', icon: ICONS.trash, danger: true, run: () => this.remove() },
    ], this.more.getBoundingClientRect()));
    this.more.contentEditable = 'false';
    const pre = document.createElement('pre');
    this.contentDOM = document.createElement('code');
    pre.append(this.contentDOM);
    this.dom.append(this.head, pre, this.more);
    this.draw(node);
  }
  button(className, icon, title, act) {
    const one = document.createElement('button');
    one.type = 'button';
    one.className = className;
    one.title = title;
    one.innerHTML = icon;
    one.dataset.menuOpener = '';
    one.addEventListener('mousedown', (event) => event.preventDefault());
    one.addEventListener('click', act);
    return one;
  }
  languages(by) {
    const now = this.node.attrs.language.toLowerCase();
    menu().show(LANGUAGES.map(([id, label]) => ({ label, active: id === now, run: () => {
      const pos = this.getPos();
      const node = this.view.state.doc.nodeAt(pos);
      if (node && node.attrs.language !== id) this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, null, { ...node.attrs, language: id }));
      this.view.focus();
    } })), by.getBoundingClientRect());
  }
  remove() {
    const pos = this.getPos();
    const node = this.view.state.doc.nodeAt(pos);
    if (node) this.view.dispatch(this.view.state.tr.delete(pos, pos + node.nodeSize).scrollIntoView());
    this.view.focus();
  }
  draw(node) {
    this.node = node;
    this.language.textContent = languageName(node.attrs.language || '') || 'auto';
  }
  update(node) {
    if (node.type !== this.node.type) return false;
    this.draw(node);
    return true;
  }
  stopEvent(event) {
    return this.head.contains(event.target) || this.more.contains(event.target);
  }
  ignoreMutation(mutation) {
    return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target);
  }
}

/** A toggle list: its arrow, opening and closing it, then what it says and holds. */
class DetailsView {
  constructor(node, view, getPos) {
    this.dom = document.createElement('div');
    this.dom.className = 'details';
    this.arrow = document.createElement('button');
    this.arrow.type = 'button';
    this.arrow.className = 'details-arrow';
    this.arrow.contentEditable = 'false';
    this.arrow.innerHTML = ICONS.chevron;
    this.arrow.addEventListener('mousedown', (event) => {
      event.preventDefault();
      const pos = getPos();
      const now = view.state.doc.nodeAt(pos);
      // Opened or closed, as it's kept, but nothing to undo.
      view.dispatch(view.state.tr.setNodeMarkup(pos, null, { ...now.attrs, open: !now.attrs.open }).setMeta('addToHistory', false));
    });
    this.contentDOM = document.createElement('div');
    this.contentDOM.className = 'details-body';
    this.dom.append(this.arrow, this.contentDOM);
    this.draw(node);
  }
  draw(node) {
    this.node = node;
    this.dom.classList.toggle('open', node.attrs.open);
    this.arrow.title = node.attrs.open ? 'Close' : 'Open';
    this.arrow.setAttribute('aria-expanded', String(node.attrs.open));
  }
  update(node) {
    if (node.type !== this.node.type) return false;
    this.draw(node);
    return true;
  }
  stopEvent(event) {
    return this.arrow.contains(event.target);
  }
  ignoreMutation(mutation) {
    return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target);
  }
}

/** The pictures and videos drawn. */
const shown = new Set();
/** Its block's files changed: each picture or video not found is looked for again. */
export function filesChanged() {
  for (const one of shown) if (one.missing) one.draw(one.node);
}

/** A picture or a video, at its address (a file of its block's, or on the web). */
class MediaView {
  constructor(node) {
    this.dom = document.createElement('span');
    this.dom.className = 'media';
    this.dom.contentEditable = 'false';
    shown.add(this);
    this.draw(node);
  }
  destroy() {
    shown.delete(this);
  }
  draw(node) {
    this.node = node;
    this.missing = false;
    const { src, alt, title } = node.attrs;
    const video = isVideo(src);
    const element = document.createElement(video ? 'video' : 'img');
    if (video) {
      element.controls = true;
      element.preload = 'metadata';
    } else {
      element.alt = alt || '';
      element.decoding = 'async';
      element.draggable = false;
    }
    if (title) element.title = title;
    element.addEventListener('error', () => {
      this.missing = true;
      const missing = document.createElement('span');
      missing.className = 'media-missing';
      missing.textContent = `${video ? 'Video' : 'Picture'} not found: ${src}`;
      element.replaceWith(missing);
    }, { once: true });
    this.dom.replaceChildren(element);
    Promise.resolve(isOwnFile(src) ? hooks.urlOf(src) : src).then((url) => {
      if (this.node.attrs.src !== src) return;
      if (url) element.src = url;
      else element.dispatchEvent(new Event('error'));
    });
  }
  update(node) {
    if (node.type !== this.node.type) return false;
    if (node.attrs.src !== this.node.attrs.src || node.attrs.alt !== this.node.attrs.alt) this.draw(node);
    this.node = node;
    return true;
  }
  selectNode() {
    this.dom.classList.add('selected');
  }
  deselectNode() {
    this.dom.classList.remove('selected');
  }
  stopEvent(event) {
    return event.target instanceof HTMLVideoElement && event.type !== 'dragstart';
  }
  ignoreMutation() {
    return true;
  }
}

/** A calendar, for one date at a time: a month's days, from Sunday, the one chosen marked; ‹ and › the months. */
class Calendar {
  constructor() {
    this.dom = document.createElement('div');
    this.dom.className = 'calendar';
    this.dom.hidden = true;
    document.body.append(this.dom);
    this.dom.addEventListener('mousedown', (event) => event.preventDefault());
    addEventListener('mousedown', (event) => !this.dom.hidden && !this.dom.contains(event.target) && this.close(), true);
    addEventListener('keydown', (event) => {
      if (this.dom.hidden || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }, true);
    addEventListener('scroll', () => this.close(), true);
  }
  show(date, rect, onPick) {
    const [year, month] = date.split('-').map(Number);
    this.chosen = date;
    this.month = new Date(year, month - 1, 1);
    this.onPick = onPick;
    this.rect = rect;
    this.dom.hidden = false;
    this.draw();
  }
  draw() {
    const first = this.month;
    const label = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
    const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    const iso = (day) => `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    const names = Array.from({ length: 7 }, (_, i) => days[i].toLocaleDateString(undefined, { weekday: 'short' }));
    this.dom.innerHTML = `<div class="calendar-head"><button type="button" class="calendar-step" data-step="-1" aria-label="Last month">${svg('<path d="M10 4L6 8l4 4"/>')}</button><span class="calendar-month"></span><button type="button" class="calendar-step" data-step="1" aria-label="Next month">${svg('<path d="M6 4l4 4-4 4"/>')}</button></div><div class="calendar-days"></div>`;
    this.dom.querySelector('.calendar-month').textContent = label;
    const grid = this.dom.querySelector('.calendar-days');
    for (const name of names) grid.append(Object.assign(document.createElement('span'), { className: 'calendar-name', textContent: name }));
    for (const day of days) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'calendar-day';
      button.textContent = String(day.getDate());
      button.classList.toggle('other', day.getMonth() !== first.getMonth());
      button.classList.toggle('chosen', iso(day) === this.chosen);
      button.classList.toggle('today', iso(day) === today());
      button.addEventListener('click', () => {
        this.close();
        this.onPick(iso(day));
      });
      grid.append(button);
    }
    for (const step of this.dom.querySelectorAll('.calendar-step')) step.addEventListener('click', () => {
      this.month = new Date(first.getFullYear(), first.getMonth() + Number(step.dataset.step), 1);
      this.draw();
    });
    // Below the date, or above it with no room there.
    const box = this.dom.getBoundingClientRect();
    const up = innerHeight - this.rect.bottom - 8 < box.height && this.rect.top > innerHeight - this.rect.bottom;
    const top = up ? this.rect.top - box.height - 6 : this.rect.bottom + 6;
    const left = Math.max(8, Math.min(this.rect.left, innerWidth - box.width - 8));
    Object.assign(this.dom.style, { top: `${Math.max(8, top)}px`, left: `${left}px` });
  }
  close() {
    this.dom.hidden = true;
  }
}
let calendarOne = null;
const calendar = () => (calendarOne ??= new Calendar());

/** Opens the calendar on the date at `pos`, to choose another. */
function openCalendar(view, pos) {
  const node = view.state.doc.nodeAt(pos);
  const dom = view.nodeDOM(pos);
  if (node?.type !== N.date || !(dom instanceof HTMLElement)) return;
  calendar().show(node.attrs.date, dom.getBoundingClientRect(), (date) => {
    const now = view.state.doc.nodeAt(pos);
    if (now?.type === N.date && now.attrs.date !== date) view.dispatch(view.state.tr.setNodeMarkup(pos, null, { date, text: null }));
    view.focus();
  });
}

/** A date: its icon and words, and, clicked, a calendar to choose another. */
class DateView {
  constructor(node, view, getPos) {
    this.view = view;
    this.getPos = getPos;
    this.dom = document.createElement('time');
    this.dom.className = 'date';
    this.dom.contentEditable = 'false';
    this.words = document.createElement('span');
    this.dom.innerHTML = ICONS.date;
    this.dom.append(this.words);
    this.dom.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      openCalendar(view, getPos());
    });
    this.draw(node);
  }
  draw(node) {
    this.node = node;
    this.dom.dateTime = node.attrs.date;
    this.words.textContent = dateWords(node.attrs);
    this.dom.title = 'Choose another day';
  }
  update(node) {
    if (node.type !== this.node.type) return false;
    this.draw(node);
    return true;
  }
  stopEvent(event) {
    return event.type === 'mousedown';
  }
  ignoreMutation() {
    return true;
  }
}

/** A table, scrolling sideways when it's wider than the page. */
class TableView {
  constructor(node) {
    this.node = node;
    this.dom = document.createElement('div');
    this.dom.className = 'table';
    this.table = document.createElement('table');
    this.contentDOM = document.createElement('tbody');
    this.table.append(this.contentDOM);
    this.dom.append(this.table);
  }
  update(node) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    return true;
  }
  ignoreMutation(mutation) {
    return mutation.type === 'attributes' && (mutation.target === this.table || this.dom.contains(mutation.target) && !this.contentDOM.contains(mutation.target));
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Writing: Markdown's shortcuts as they're typed, keys, what a line says when it's empty, clicks on links, and what's
// pasted or dropped.

const shortcuts = inputRules({
  rules: [
    textblockTypeInputRule(/^(#{1,3})\s$/, N.heading, (found) => ({ level: found[1].length })),
    wrappingInputRule(/^\s*([-+*])\s$/, N.bullet_list),
    wrappingInputRule(/^(\d+)\.\s$/, N.ordered_list, (found) => ({ order: Number(found[1]) }), (found, node) => node.childCount + node.attrs.order === Number(found[1])),
    wrappingInputRule(/^\s*>\s$/, N.blockquote),
    textblockTypeInputRule(/^```$/, N.code_block),
    // A box (`[] `, `[ ] `, `[x] `) at a line's start: a checklist's item.
    new InputRule(/^\[( |x)?\]\s$/, (state, found, start, end) => {
      const tr = state.tr.delete(start, end);
      const $from = tr.doc.resolve(start);
      const checked = found[1] === 'x';
      if ($from.depth >= 2 && $from.node(-1).type === N.list_item) return tr.setNodeMarkup($from.before(-1), null, { checked });
      const range = $from.blockRange();
      const wrapping = range && findWrappingFor(range);
      if (!wrapping) return null;
      tr.wrap(range, wrapping);
      const $item = tr.doc.resolve(tr.mapping.map(start));
      return tr.setNodeMarkup($item.before(-1), null, { checked });
    }),
    // `---` alone on a line: a divider.
    new InputRule(/^---$/, (state, _, start, end) => {
      const $from = state.doc.resolve(start);
      if ($from.parent.type !== N.paragraph || $from.depth !== 1) return null;
      const tr = state.tr.replaceWith($from.before(), $from.after(), [N.horizontal_rule.create(), N.paragraph.create()]);
      return tr.setSelection(TextSelection.create(tr.doc, $from.before() + 2));
    }),
  ],
});
function findWrappingFor(range) {
  const list = N.bullet_list.createAndFill();
  if (!range.parent.canReplaceWith(range.startIndex, range.endIndex, N.bullet_list)) return null;
  return [{ type: N.bullet_list, attrs: { tight: list.attrs.tight } }, { type: N.list_item, attrs: { checked: false } }];
}

/** Enter in a list's item: a new item, a checklist's unticked; on an empty one, out of the list. */
const newItem = (state, dispatch) => {
  const listed = itemAt(state.selection.$from);
  if (!listed || state.selection.$from.parent.type.spec.code) return false;
  return splitListItem(N.list_item, listed.item.attrs.checked === null ? undefined : { checked: false })(state, dispatch);
};
/**
 * Enter in a toggle's title: into what it holds, opened, on its first line (an empty one, or one made, the words after
 * the caret on it).
 */
const fromSummary = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if ($from.parent.type !== N.summary || !$from.sameParent($to)) return false;
  if (dispatch) {
    const details = $from.node(-1);
    const at = $from.before(-1);
    const tr = state.tr;
    if (!details.attrs.open) tr.setNodeMarkup(at, null, { ...details.attrs, open: true });
    const after = $from.parent.content.cut($to.parentOffset);
    tr.delete($from.pos, $from.end());
    const body = tr.mapping.map($from.after());
    const first = tr.doc.nodeAt(body);
    if (after.size === 0 && first?.type === N.paragraph && first.content.size === 0) tr.setSelection(TextSelection.create(tr.doc, body + 1));
    else {
      tr.insert(body, N.paragraph.create(null, after));
      tr.setSelection(TextSelection.create(tr.doc, body + 1));
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/** Backspace at a line's start: a heading, code, a list's item, a quote's line, made a line of words first. */
const unmake = (state, dispatch, view) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset > 0) return false;
  const line = $from.parent;
  if (line.type === N.heading || line.type === N.code_block) return setBlockType(N.paragraph)(state, dispatch);
  if (itemAt($from) && $from.index(-1) === 0) return liftListItem(N.list_item)(state, dispatch);
  const wrapper = $from.depth >= 2 ? $from.node(-1).type : null;
  if ((wrapper === N.blockquote || wrapper === N.callout) && $from.index(-1) === 0) return lift(state, dispatch);
  if (line.type === N.summary && line.content.size === 0) {
    // An empty toggle's line: the toggle made what it holds.
    const details = $from.node(-1);
    const at = $from.before(-1);
    if (dispatch) {
      const inside = [];
      details.forEach((child, _, i) => i > 0 && inside.push(child));
      const tr = state.tr.replaceWith(at, at + details.nodeSize, inside);
      dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1))));
    }
    return true;
  }
  return false;
};

/** ↓ at the end of code the page ends with: a line after it, to go on writing. */
const outOfCode = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.type.spec.code || $from.pos !== $from.end() || $from.after() !== state.doc.content.size) return false;
  return exitCode(state, dispatch);
};

const keys = keymap({
  ArrowDown: outOfCode,
  'Mod-z': undo,
  'Shift-Mod-z': redo,
  'Mod-y': redo,
  'Mod-b': toggleMark(M.strong),
  'Mod-i': toggleMark(M.em),
  'Mod-e': toggleMark(M.code),
  'Shift-Mod-x': toggleMark(M.strike),
  'Shift-Mod-s': toggleMark(M.strike),
  Enter: chainCommands(newItem, fromSummary),
  Backspace: chainCommands(undoInputRule, unmake),
  Tab: chainCommands(goToNextCell(1), (state, dispatch) => (itemAt(state.selection.$from) ? sinkListItem(N.list_item)(state, dispatch) || true : false)),
  'Shift-Tab': chainCommands(goToNextCell(-1), (state, dispatch) => (itemAt(state.selection.$from) ? liftListItem(N.list_item)(state, dispatch) || true : false)),
  'Mod-Enter': (state, dispatch) => {
    // A checklist's item ticked, or not.
    const listed = itemAt(state.selection.$from);
    if (!listed || listed.item.attrs.checked === null) return false;
    dispatch?.(state.tr.setNodeMarkup(listed.at, null, { checked: !listed.item.attrs.checked }).setMeta('tick', true));
    return true;
  },
});

/** Whether the page has the keyboard: what an empty line says depends on it. */
const focusKey = new PluginKey('focus');
const focus = new Plugin({
  key: focusKey,
  state: { init: () => false, apply: (tr, was) => tr.getMeta(focusKey) ?? was },
  props: {
    handleDOMEvents: {
      focus: (view) => (view.dispatch(view.state.tr.setMeta(focusKey, true)), false),
      blur: (view) => (view.dispatch(view.state.tr.setMeta(focusKey, false)), false),
    },
  },
});
/** What an empty page, and the empty line the caret's on, say. */
const hints = new Plugin({
  props: {
    decorations(state) {
      const { doc, selection } = state;
      const found = [];
      const only = doc.childCount === 1 && doc.firstChild.type === N.paragraph && doc.firstChild.content.size === 0;
      if (only) found.push(Decoration.node(0, doc.firstChild.nodeSize, { class: 'empty', 'data-hint': 'Write, or press / for blocks' }));
      else if (focusKey.getState(state) && selection.empty) {
        const { $from } = selection;
        const line = $from.parent;
        if ($from.depth >= 1 && line.content.size === 0 && line.isTextblock && !line.type.spec.code) {
          const hint = line.type === N.heading ? `Heading ${line.attrs.level}` : line.type === N.summary ? 'Toggle' : '';
          if (hint) found.push(Decoration.node($from.before(), $from.after(), { class: 'empty', 'data-hint': hint }));
        }
      }
      return DecorationSet.create(doc, found);
    },
  },
});

/** Opens what a link links to: an object mentioned (`mixer://<its id>`), or a page on the web. */
function follow(href) {
  const id = /^mixer:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(href)?.[1];
  if (id) hooks.open(id.toLowerCase());
  else if (/^(https?:|mailto:)/i.test(href)) hooks.openWeb(href);
}

const writing = new Plugin({
  props: {
    handleDOMEvents: {
      // Escape, but for `/`'s menu, is the window's (closing it): ProseMirror would take it as its own, and keep it.
      keydown: (view, event) => event.key === 'Escape' && !event.isComposing && !slashKey.getState(view.state),
    },
    // A link clicked opens what it links to (the caret's put in it with the arrow keys, or a click beside it).
    handleClick(view, _pos, event) {
      if (event.button !== 0 || event.shiftKey || event.altKey) return false;
      const link = event.target.closest?.('a[href]');
      if (!link || !view.dom.contains(link)) return false;
      follow(link.getAttribute('href'));
      return true;
    },
    handlePaste(view, event) {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length) {
        addFiles(view, files);
        return true;
      }
      // An address pasted over words: they link to it.
      const text = event.clipboardData?.getData('text/plain')?.trim() ?? '';
      const { from, to, empty } = view.state.selection;
      if (!empty && /^(https?:\/\/|mailto:|mixer:\/\/)\S+$/i.test(text) && !view.state.selection.$from.parent.type.spec.code) {
        view.dispatch(view.state.tr.addMark(from, to, M.link.create({ href: text })));
        return true;
      }
      return false;
    },
    handleDrop(view, event, _slice, moved) {
      const files = [...(event.dataTransfer?.files ?? [])];
      if (moved || files.length === 0) return false;
      const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (at) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at.pos))));
      addFiles(view, files);
      return true;
    },
    // Markdown pasted as text is read as Markdown; what's copied is written as it.
    clipboardTextParser(text, $context, plain) {
      if (plain || $context.parent.type.spec.code) return undefined;
      return Slice.maxOpen(parse(text).content);
    },
    clipboardTextSerializer(slice) {
      try {
        return serialize(schema.node('doc', null, slice.content)).replace(/\n$/, '');
      } catch {
        return slice.content.textBetween(0, slice.content.size, '\n\n');
      }
    },
  },
});

const plugins = [
  slash,
  shortcuts,
  keys,
  // ProseMirror's own keys, but Escape, which selects the block around the caret there: here it closes the window.
  keymap(Object.fromEntries(Object.entries(baseKeymap).filter(([key]) => key !== 'Escape'))),
  history(),
  dropCursor({ color: '#0a64d8', width: 2 }),
  gapCursor(),
  tableEditing(),
  focus,
  hints,
  writing,
  grip,
  tableControls,
];

// ---------------------------------------------------------------------------------------------------------------------
// The bar at the foot of the page: its text's style, a table, a picture or video, a checklist, and more.

/** Makes the bar in `parent`, acting on `view`. */
function makeBar(view, parent) {
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Blocks');
  const button = (icon, title, act) => {
    const one = document.createElement('button');
    one.type = 'button';
    one.className = 'bar-button';
    one.title = title;
    one.setAttribute('aria-label', title);
    one.innerHTML = icon;
    one.dataset.menuOpener = '';
    one.addEventListener('mousedown', (event) => event.preventDefault());
    one.addEventListener('click', () => act(one));
    bar.append(one);
    return one;
  };
  const run = (id) => choose(view, id);
  const above = (one) => one.getBoundingClientRect();
  button(ICONS.style, 'Fonts', (one) => {
    // Its headings' font, and its text's, each chosen from the fonts there are, drawn in it.
    const fonts = (which) => () => {
      const now = hooks.fonts()[which];
      return Object.entries(FONTS).flatMap(([id, font], at) => [
        ...(at === 3 ? [{ line: true }] : []),
        { id, label: font.label, font: font.stack, active: id === now, run: () => hooks.setFont(which, id) },
      ]);
    };
    const now = hooks.fonts();
    menu().show([
      { id: 'headings', label: 'Headings', hint: FONTS[now.headings]?.label, items: fonts('headings'), run: () => {} },
      { id: 'text', label: 'Text', hint: FONTS[now.text]?.label, items: fonts('text'), run: () => {} },
    ], above(one), { above: true });
  });
  bar.append(Object.assign(document.createElement('span'), { className: 'bar-line' }));
  button(ICONS.table, 'Table', () => run('table'));
  button(ICONS.media, 'Image or video', () => run('media'));
  button(ICONS.check, 'Checklist', () => run('check'));
  button(ICONS.more, 'More', (one) => {
    // How long the page is, then the rest of the blocks.
    const text = view.state.doc.textBetween(0, view.state.doc.content.size, ' ', ' ');
    const count = text.split(/\s+/).filter(Boolean).length;
    menu().show([
      { heading: `${count} ${count === 1 ? 'word' : 'words'}` },
      { heading: `${text.length} ${text.length === 1 ? 'character' : 'characters'}` },
      ...kindItems(['bullet', 'numbered', 'toggle'], run),
      { line: true },
      ...kindItems(['quote', 'code', 'divider'], run),
      { line: true },
      ...kindItems(['date'], run),
    ], above(one), { above: true });
  });
  parent.append(bar);
  return bar;
}

// ---------------------------------------------------------------------------------------------------------------------
// The page.

/**
 * Makes the page in `parent`, its text `text`: `changed(tr)` hears each change to it; `given` says how it reaches its
 * view (see `hooks`).
 */
export function makePage({ parent, text = '', changed, given = {} }) {
  Object.assign(hooks, given);
  const view = new EditorView(parent, {
    state: stateOf(parse(text)),
    nodeViews: {
      list_item: (node, view, getPos) => new ItemView(node, view, getPos),
      callout: (node, view, getPos) => new CalloutView(node, view, getPos),
      code_block: (node, view, getPos) => new CodeView(node, view, getPos),
      details: (node, view, getPos) => new DetailsView(node, view, getPos),
      image: (node) => new MediaView(node),
      date: (node, view, getPos) => new DateView(node, view, getPos),
      table: (node) => new TableView(node),
    },
    // A link drawn as its mark says, its attributes changed by others (Mixer's runtime, making it reached with Tab) never
    // read back into the page.
    markViews: {
      link: (mark) => {
        const dom = document.createElement('a');
        dom.href = mark.attrs.href;
        if (mark.attrs.title) dom.title = mark.attrs.title;
        if (mark.attrs.form) dom.dataset.form = mark.attrs.form;
        dom.rel = 'noopener noreferrer';
        return { dom, ignoreMutation: (mutation) => mutation.type === 'attributes' };
      },
    },
    attributes: { spellcheck: 'true', 'aria-label': 'Page', autocapitalize: 'sentences' },
    // The caret kept in sight above the bar at the foot of the page.
    scrollThreshold: { top: 24, bottom: 96, left: 0, right: 0 },
    scrollMargin: { top: 24, bottom: 96, left: 0, right: 0 },
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr));
      changed(tr);
    },
  });
  makeBar(view, document.body);
  return view;
}
/** A page's state, of `doc`: a new one forgets what could be undone. */
export const stateOf = (doc) => EditorState.create({ doc, plugins });

/** What's from elsewhere (another window, Claude): never undone here, nor kept again. */
export const isRemote = (tr) => tr.getMeta('remote') === true;
/** Whether a change ticked a box: kept at once. */
export const isTick = (tr) => tr.getMeta('tick') === true;

/** Changes the page to `doc`, from elsewhere: only what differs, so the caret, and what's in sight, stay. */
export function replaceDoc(view, doc) {
  const now = view.state.doc;
  const tr = view.state.tr;
  const start = now.content.findDiffStart(doc.content);
  if (start !== null) {
    let { a, b } = now.content.findDiffEnd(doc.content);
    const overlap = start - Math.min(a, b);
    if (overlap > 0) {
      a += overlap;
      b += overlap;
    }
    try {
      tr.replace(start, a, doc.slice(start, b));
    } catch {
      // What changed can't be put in as it is: the page is put in whole.
      tr.replaceWith(0, tr.doc.content.size, doc.content);
    }
  }
  for (const name of ['front', 'references']) if (now.attrs[name] !== doc.attrs[name]) tr.setDocAttribute(name, doc.attrs[name]);
  if (!tr.docChanged) return;
  view.dispatch(tr.setMeta('addToHistory', false).setMeta('remote', true));
}

/** The caret put at the page's end (on a new line, after anything but words), `text` written there. */
export function writeAtEnd(view, text) {
  const { doc } = view.state;
  const last = doc.lastChild;
  const tr = view.state.tr;
  if (!last || last.type !== N.paragraph) tr.insert(doc.content.size, N.paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, tr.doc.content.size - 1));
  if (text) tr.insertText(text);
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

export { parse, serialize, titleOf, filesOf };
