/**
 * The File block's reader: how it draws a file it doesn't write in. Loaded by its view (`import('./reader.js')`).
 *
 * A file is drawn by its type, its media type or else its name's extension: plain text and JSON as they're written; a
 * CSV's rows as a table; a picture; a PDF in the browser's own reader; audio and video to play; anything else as its
 * name, its size, and a way to download it. Markdown is the view's own, written in; read here (too large to write in),
 * it's drawn as it's written. What it draws is made with the DOM, never as HTML; its handlers are added by script, as a
 * view runs no script put in its page; and it reaches nothing but the file's address.
 */

/** The most of a text file that's read and drawn: past it, its first part is, saying so. */
const READ_MOST = 4_000_000;
/** The most of a CSV's rows drawn under its header. */
const ROWS_MOST = 500;

/**
 * Draws a file (`{ name, type, size, url, text? }`, as the view's block gives it) in `element`, in place of what it
 * held, settling once it's drawn; `download`, given, is how it's downloaded. A text file whose text isn't given is read
 * from its address; what's read for an element drawn again meanwhile (another file, anything else) is let go.
 */
export async function showFile(element, file, options = {}) {
  styled(element.ownerDocument);
  const kind = kindOf(file);
  if (kind === 'pdf') {
    // The browser's own reader, filling the element.
    const reader = make('iframe', 'mixer-file mixer-file-pdf');
    reader.title = file.name;
    reader.src = file.url;
    element.replaceChildren(reader);
    return;
  }
  const root = make('div', `mixer-file mixer-file-${kind === 'markdown' ? 'text' : kind}`);
  element.replaceChildren(root);
  if (onDark(root)) root.classList.add('mixer-file-dark');
  /** Whether the element still shows this file. */
  const showing = () => root.parentNode === element;
  if (kind === 'image') {
    const picture = make('img', 'mixer-file-picture');
    picture.alt = file.name;
    picture.decoding = 'async';
    // One the browser can't draw (a HEIC photo, in Chrome) is its name, its size, and a way to download it.
    picture.addEventListener('error', () => showing() && card(root, file, kind, options, 'It can’t be shown here.'), { once: true });
    picture.src = file.url;
    root.append(picture);
  } else if (kind === 'audio' || kind === 'video') {
    const media = make(kind);
    media.controls = true;
    media.preload = 'metadata';
    media.setAttribute('aria-label', file.name);
    if (kind === 'video') media.playsInline = true;
    media.addEventListener('error', () => showing() && card(root, file, kind, options, 'It can’t be played here.'), { once: true });
    media.src = file.url;
    root.append(media);
  } else if (kind === 'other') card(root, file, kind, options);
  else await read(root, file, kind, options, showing);
}

/** The media types that say nothing of what a file is: its name's extension says it. */
const UNTYPED = new Set(['', 'application/octet-stream', 'binary/octet-stream']);
const all = (kind, extensions) => Object.fromEntries(extensions.map((one) => [one, kind]));
/** What a file's name's extension says it is. */
const NAMED = {
  md: 'markdown', markdown: 'markdown', csv: 'csv', tsv: 'csv', pdf: 'pdf',
  ...all('image', ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'heic', 'heif', 'bmp', 'ico', 'tif', 'tiff']),
  ...all('audio', ['mp3', 'm4a', 'aac', 'wav', 'aif', 'aiff', 'flac', 'ogg', 'oga', 'opus']),
  ...all('video', ['mp4', 'm4v', 'mov', 'webm', 'ogv']),
  // Text of any kind (code, settings, subtitles), drawn as it's written; one that isn't (a video called `.ts`) says so.
  ...all('text', ['txt', 'log', 'json', 'jsonl', 'ndjson', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'xml', 'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'sh', 'zsh', 'swift', 'go', 'rs', 'c', 'h', 'cpp', 'hpp', 'java', 'kt', 'sql', 'srt', 'vtt', 'diff', 'patch']),
};

/**
 * How a file is drawn (`markdown`, `csv`, `text`, `image`, `pdf`, `audio`, `video`, or `other`): by its media type, or
 * else by its name's extension. Called plain text, a Markdown or CSV file (`.md`, `.csv`) is drawn as one.
 */
export function kindOf(file) {
  const type = String(file.type ?? '').split(';')[0].trim().toLowerCase();
  const named = NAMED[/\.([a-z0-9]+)$/i.exec(file.name ?? '')?.[1].toLowerCase() ?? ''];
  const typed = typedAs(type);
  if (typed === 'text' && type === 'text/plain' && (named === 'markdown' || named === 'csv')) return named;
  if (typed) return typed;
  // A PDF is shown by the browser's reader only when it's served as one: by its name, only when nothing else says what it is.
  if (named === 'pdf' && !UNTYPED.has(type)) return 'other';
  return named ?? 'other';
}
/** What a media type says a file is: none, for one it doesn't tell. */
function typedAs(type) {
  if (UNTYPED.has(type)) return null;
  if (type === 'text/markdown' || type === 'text/x-markdown') return 'markdown';
  if (type === 'text/csv' || type === 'application/csv' || type === 'text/tab-separated-values') return 'csv';
  if (type.startsWith('text/') || /^application\/(json|xml|javascript|x-javascript|yaml|x-yaml|toml|sql|x-sh|x-ndjson)$/.test(type) || /^application\/.+\+(json|xml)$/.test(type)) return 'text';
  if (type.startsWith('image/')) return 'image';
  if (type === 'application/pdf') return 'pdf';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  return null;
}

/** An element, with its classes and its words. */
function make(tag, className = '', words) {
  const one = document.createElement(tag);
  if (className) one.className = className;
  if (words !== undefined) one.textContent = words;
  return one;
}

/** Whether what's drawn is on a dark style, its ink light: the browser's own controls (a player's, a scroll bar's) are dark then. */
function onDark(element) {
  const color = getComputedStyle(element).color;
  const values = (color.replace(/^[a-z-]+\(\s*(?:[a-z][\w-]*\s+)?/i, '').match(/[\d.]+/g) ?? []).map(Number);
  if (values.length < 3) return false;
  const scale = color.startsWith('color(') ? 255 : 1;
  return (0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2]) * scale > 128;
}

/** A size, as the Finder says it: bytes, KB, MB, GB, each a thousand of the one before. */
export function sizeOf(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1000) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 999.5 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${value < 9.95 ? value.toFixed(1).replace(/\.0$/, '') : Math.round(value)} ${units[unit]}`;
}

/** The button that downloads the file, when the view gives a way to. */
function downloadButton(options) {
  const download = options.download;
  if (!download) return null;
  const button = make('button', 'mixer-file-download', 'Download');
  button.type = 'button';
  button.addEventListener('click', () => download());
  return button;
}

/** A file drawn as its name, its size, and a way to download it: anything that isn't drawn otherwise, and one that
 *  can't be (saying why). */
function card(root, file, kind, options, why = '') {
  const dark = root.classList.contains('mixer-file-dark');
  root.className = 'mixer-file mixer-file-card';
  root.classList.toggle('mixer-file-dark', dark);
  const icon = make('div', 'mixer-file-icon', kind === 'image' ? '🖼️' : kind === 'audio' ? '🎵' : kind === 'video' ? '🎬' : '📄');
  icon.setAttribute('aria-hidden', 'true');
  const button = downloadButton(options);
  root.replaceChildren(icon, make('div', 'mixer-file-name', file.name), make('div', 'mixer-file-facts', sizeOf(file.size)), ...(why ? [make('div', 'mixer-file-why', why)] : []), ...(button ? [button] : []));
}

/** A line under what's drawn saying what isn't, with a way to download it all. */
function under(words, options) {
  const line = make('p', 'mixer-file-more');
  const button = downloadButton(options);
  line.append(make('span', '', words), ...(button ? [button] : []));
  return line;
}

/** Why an address wasn't read: what the engine said, or its status. */
async function failure(response) {
  const said = await response.json().catch(() => null);
  const error = typeof said === 'object' && said !== null ? said.error : undefined;
  return typeof error === 'string' ? error : `${response.status} ${response.statusText}`.trim();
}

/** What reads a text file's bytes: in the character set its type says, or else UTF-8. */
function textDecoder(type) {
  const label = /;\s*charset="?([^";\s]+)/i.exec(type ?? '')?.[1];
  try {
    return new TextDecoder(label ?? 'utf-8');
  } catch {
    return new TextDecoder();
  }
}

/** Whether what's read isn't text: a character no text has (NUL) at its start. */
const binary = (text) => text.slice(0, 8192).includes('\u0000');

/** Reads a text file, given or from its address, and draws it: a CSV as a table, any other as it's written. What can't
 *  be read is said, with a way to download it. */
async function read(root, file, kind, options, showing) {
  // It says it's loading only once it takes a moment, so what's drawn at once never flickers.
  const loading = setTimeout(() => {
    if (showing() && !root.firstChild) root.append(make('p', 'mixer-file-quiet', 'Loading…'));
  }, 250);
  try {
    if (kind === 'csv') return await sheet(root, file, options, showing);
    const { text, whole } = await textOf(file, showing);
    if (!showing()) return;
    if (binary(text)) return card(root, file, kind, options, 'It isn’t text.');
    root.replaceChildren(text.trim() ? make('pre', 'mixer-file-plain', text) : make('p', 'mixer-file-quiet', 'It’s empty.'));
    if (!whole) root.append(under(`Its first ${sizeOf(READ_MOST)} is shown, of ${sizeOf(file.size)}.`, options));
  } catch (error) {
    if (showing()) card(root, file, kind, options, `It couldn’t be read: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(loading);
  }
}

/**
 * A text file's text: given, or read from its address, at most READ_MOST of it, cut at its last line break; the rest
 * isn't asked for (a range), or, sent anyway, isn't read. `whole` when it's all of it.
 */
async function textOf(file, showing) {
  if (typeof file.text === 'string') return { text: file.text, whole: true };
  const cut = file.size > READ_MOST;
  const response = await fetch(file.url, cut ? { headers: { Range: `bytes=0-${READ_MOST - 1}` } } : {});
  if (!response.ok) throw new Error(await failure(response));
  const parts = [];
  let got = 0;
  let ended = !response.body;
  const reader = response.body?.getReader();
  while (reader && got < READ_MOST && showing()) {
    const { done, value } = await reader.read();
    if (done) {
      ended = true;
      break;
    }
    parts.push(value);
    got += value.length;
  }
  if (reader && !ended) void reader.cancel().catch(() => {});
  const bytes = new Uint8Array(Math.min(got, READ_MOST));
  let at = 0;
  for (const part of parts) {
    const room = bytes.length - at;
    if (room <= 0) break;
    bytes.set(part.length > room ? part.subarray(0, room) : part, at);
    at += Math.min(room, part.length);
  }
  let text = textDecoder(file.type).decode(bytes);
  const whole = response.status !== 206 && (ended || got >= file.size);
  if (!whole) text = text.slice(0, text.lastIndexOf('\n') + 1) || text;
  return { text, whole };
}

/**
 * A CSV, drawn as a table: its first row its header, at most ROWS_MOST rows under it, and how many more there are.
 * Read from its address, it's read as it comes, the rows past those drawn only counted; the table's drawn once it has
 * them, while the rest are.
 */
async function sheet(root, file, options, showing) {
  const csv = csvReader(ROWS_MOST + 1);
  /** Draws the rows kept, and gives the line under them, which says how many more there are; none, with no rows. */
  const draw = () => {
    root.replaceChildren();
    const [head, ...body] = csv.rows;
    if (!head) {
      root.append(make('p', 'mixer-file-quiet', 'It’s empty.'));
      return null;
    }
    const box = table(head, body);
    const line = make('p', 'mixer-file-more');
    root.append(box, line);
    scrolls(box);
    return line;
  };
  const say = (line, counted) => {
    if (!line) return;
    const more = csv.count - csv.rows.length;
    if (!counted) return line.replaceChildren(make('span', '', 'Counting its rows…'));
    if (more <= 0) return line.remove();
    line.replaceWith(under(`${more.toLocaleString()} more ${more === 1 ? 'row' : 'rows'}`, options));
  };
  if (typeof file.text === 'string') {
    if (binary(file.text)) return card(root, file, 'csv', options, 'It isn’t text.');
    csv.feed(file.text);
    csv.end();
    return say(draw(), true);
  }
  const response = await fetch(file.url);
  if (!response.ok) throw new Error(await failure(response));
  const reader = response.body?.getReader();
  const decoder = textDecoder(file.type);
  let line;
  let first = true;
  while (reader) {
    const { done, value } = await reader.read();
    if (!showing()) return void reader.cancel().catch(() => {});
    if (done) break;
    const text = decoder.decode(value, { stream: true });
    if (first && text && binary(text)) {
      void reader.cancel().catch(() => {});
      return card(root, file, 'csv', options, 'It isn’t text.');
    }
    first &&= !text;
    csv.feed(text);
    if (line === undefined && csv.full) say((line = draw()), false);
  }
  csv.feed(decoder.decode());
  csv.end();
  say(line === undefined ? draw() : line, true);
}

/**
 * Reads a CSV as it comes, in parts: its first `keep` rows kept, each its cells, and every row counted. Its cells are
 * split at its delimiter (a comma, or a semicolon or a tab, as its first line says), a cell between quotes holding it,
 * a line break, and a quote written twice; a blank line is no row.
 */
function csvReader(keep) {
  const rows = [];
  let count = 0;
  let delimiter = -1;
  let row = [];
  let cell = '';
  /** 0 at a cell's start, 1 in one, 2 between its quotes, 3 at a quote between them (its end, or one written twice). */
  let state = 0;
  /** Whether the row read has anything in it. */
  let any = false;
  /** Whether the last character was a carriage return, which a line feed after it goes with. */
  let returned = false;
  let keeping = true;
  const endCell = () => {
    if (keeping) row.push(cell);
    cell = '';
    state = 0;
  };
  const endRow = () => {
    if (any) {
      endCell();
      if (keeping) rows.push(row);
      count++;
      keeping = rows.length < keep;
    }
    row = [];
    cell = '';
    state = 0;
    any = false;
  };
  return {
    rows,
    get count() {
      return count;
    },
    /** Whether it has all the rows it keeps. */
    get full() {
      return !keeping;
    },
    feed(text) {
      if (delimiter < 0 && text) {
        text = text.replace(/^﻿/, '');
        delimiter = delimiterOf(text);
      }
      for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        if (returned) {
          returned = false;
          if (c === 10) continue;
        }
        if (state === 2) {
          if (c === 34) state = 3;
          else if (keeping) cell += text[i];
          continue;
        }
        if (state === 3) {
          if (c === 34) {
            if (keeping) cell += '"';
            state = 2;
            continue;
          }
          state = 1;
        }
        if (c === delimiter) {
          endCell();
          any = true;
        } else if (c === 10 || c === 13) {
          endRow();
          returned = c === 13;
        } else if (c === 34 && state === 0) {
          state = 2;
          any = true;
        } else {
          if (keeping) cell += text[i];
          state = 1;
          any = true;
        }
      }
    },
    end() {
      endRow();
    },
  };
}

/** A CSV's delimiter, as its first line says: a comma, unless it has more semicolons or tabs, outside quotes. */
function delimiterOf(text) {
  const counts = new Map([[44, 0], [59, 0], [9, 0]]);
  let quoted = false;
  for (let i = 0; i < text.length && i < 65536; i++) {
    const c = text.charCodeAt(i);
    if (c === 34) quoted = !quoted;
    else if (quoted) continue;
    else if (c === 10 || c === 13) break;
    else if (counts.has(c)) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  let best = 44;
  for (const [c, n] of counts) if (n > (counts.get(best) ?? 0)) best = c;
  return best;
}

/** A table of rows under a header, each as wide as the widest. */
function table(head, body) {
  const width = Math.max(head.length, ...body.map((row) => row.length));
  const box = make('div', 'mixer-file-sheet');
  const grid = make('table');
  const top = grid.createTHead().insertRow();
  for (let n = 0; n < width; n++) {
    const th = make('th');
    th.scope = 'col';
    th.append(cellOf(head[n] ?? ''));
    top.append(th);
  }
  const rows = grid.createTBody();
  for (const row of body) {
    const tr = rows.insertRow();
    for (let n = 0; n < width; n++) tr.insertCell().append(cellOf(row[n] ?? ''));
  }
  box.append(grid);
  return box;
}
/** A table's cell: its lines kept; a short value kept on its line, a word too long for one broken anywhere. */
const cellOf = (words) => make('div', `mixer-file-cell${/\S{24}/.test(words) ? ' mixer-file-long' : !words.includes('\n') && shortCell(words) ? ' mixer-file-short' : ''}`, words);

/** A table's cell kept on one line: a word or two (14 characters), or a value of figures (a phone number, a date, an
 *  amount) of 24 with two words at most; a phrase wraps. */
function shortCell(words = '') {
  return words.length <= 14 || (words.length <= 24 && /\d/.test(words) && (words.match(/\p{L}{2,}/gu) ?? []).length <= 2);
}

/**
 * A box that scrolls sideways (a table) fades out at each edge it has more past, and, while there's more of it than
 * shows, is reached with Tab and scrolled with the arrow keys (Safari reaches none on its own).
 */
function scrolls(box) {
  if (typeof ResizeObserver === 'undefined') return;
  const look = () => {
    const more = box.scrollWidth - box.clientWidth;
    box.classList.toggle('mixer-file-fade-left', more > 1 && box.scrollLeft > 1);
    box.classList.toggle('mixer-file-fade-right', more > 1 && box.scrollLeft < more - 1);
    const scrolling = more > 1 || box.scrollHeight > box.clientHeight + 1;
    if (scrolling === box.hasAttribute('tabindex')) return;
    if (!scrolling) {
      box.removeAttribute('tabindex');
      box.removeAttribute('role');
      box.removeAttribute('aria-label');
      return;
    }
    box.tabIndex = 0;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Table');
  };
  // Looked at again as it's laid out anew (narrower): an observer, not the window's resize, let go of once it's gone
  // (drawn over), so nothing's kept.
  const observer = new ResizeObserver(() => (box.isConnected ? look() : observer.disconnect()));
  box.addEventListener('scroll', look, { passive: true });
  observer.observe(box);
}

/** The reader's styles, put in a page once, before its own, so the view's own say over them. Every color is the view's
 *  style's (`--mixer-ink`, `--mixer-line`, `--mixer-fill`), so a file reads on a light style and on a dark one. */
function styled(doc) {
  if (doc.getElementById('mixer-file-style')) return;
  const style = doc.createElement('style');
  style.id = 'mixer-file-style';
  style.textContent = CSS;
  (doc.head ?? doc.documentElement).prepend(style);
}
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const CSS = `
.mixer-file { box-sizing: border-box; }
/* On a dark style (its ink light), the browser's own controls are dark. */
.mixer-file-dark { color-scheme: dark; }
.mixer-file-quiet { margin: 0; font-size: 13px; opacity: .65; }
/* What isn't drawn (a CSV's rows past the first, a long text's rest), and a way to download it all. */
.mixer-file-more { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 12px 0 0; font-size: 13px; }
.mixer-file-more > span { opacity: .7; }
.mixer-file-download { flex: none; padding: 6px 14px; font: inherit; font-size: 13px; font-weight: 500; color: inherit; background: var(--mixer-fill); border: 0; border-radius: 7px; cursor: pointer; }
.mixer-file-download:hover { background: color-mix(in srgb, var(--mixer-ink) 18%, transparent); }
.mixer-file-download:focus-visible, .mixer-file [tabindex]:focus-visible { outline: 2px solid color-mix(in srgb, var(--mixer-ink) 45%, transparent); outline-offset: 1px; }

/* Plain text and JSON, as they're written, wrapped. */
pre.mixer-file-plain { margin: 0; padding: 0; font: 13px/1.55 ${MONO}; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; color: inherit; background: none; }

/* A CSV: a table as wide as the room at most, scrolling sideways in its box when it can't be narrower. */
.mixer-file-sheet { max-width: 100%; overflow-x: auto; }
.mixer-file-sheet table { border-collapse: collapse; font-size: 13px; line-height: 1.45; }
.mixer-file-sheet th, .mixer-file-sheet td { padding: 4px 10px; text-align: left; vertical-align: top; border: 1px solid var(--mixer-line); }
.mixer-file-sheet th { font-weight: 600; background: var(--mixer-fill); }
.mixer-file-sheet .mixer-file-cell { white-space: pre-line; }
/* A short value (a phone number, a date, a city) stays on its line: the table scrolls sideways before it breaks one. */
.mixer-file .mixer-file-cell.mixer-file-long { min-width: 14ch; overflow-wrap: anywhere; }
.mixer-file .mixer-file-cell.mixer-file-short { white-space: nowrap; }

/* A picture, as wide as the room at most; a PDF, filling it; audio and video, as wide as it. */
.mixer-file-picture { display: block; max-width: 100%; height: auto; margin: 0 auto; }
iframe.mixer-file-pdf { display: block; flex: 1 1 auto; width: 100%; height: 100%; min-height: 320px; border: 0; }
.mixer-file-audio > audio { display: block; width: 100%; }
.mixer-file-video > video { display: block; width: 100%; height: auto; max-height: 80vh; }

/* Anything else: its name and its size, in the middle, and a way to download it. */
.mixer-file-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 100%; padding: 40px 16px; text-align: center; }
.mixer-file-icon { margin-bottom: 8px; font-size: 44px; line-height: 1; }
.mixer-file-name { max-width: min(100%, 48ch); font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.mixer-file-facts, .mixer-file-why { max-width: min(100%, 60ch); font-size: 13px; opacity: .7; overflow-wrap: anywhere; }
.mixer-file-card > .mixer-file-download { margin-top: 12px; }

/* A box scrolling sideways fades out at an edge it has more past; given the keyboard, its ring drawn whole. */
.mixer-file-fade-left { -webkit-mask-image: linear-gradient(to right, transparent, #000 32px); mask-image: linear-gradient(to right, transparent, #000 32px); }
.mixer-file-fade-right { -webkit-mask-image: linear-gradient(to left, transparent, #000 32px); mask-image: linear-gradient(to left, transparent, #000 32px); }
.mixer-file-fade-left.mixer-file-fade-right { -webkit-mask-image: linear-gradient(to right, transparent, #000 32px, #000 calc(100% - 32px), transparent); mask-image: linear-gradient(to right, transparent, #000 32px, #000 calc(100% - 32px), transparent); }
.mixer-file [tabindex]:focus-visible { outline-offset: 2px; -webkit-mask-image: none; mask-image: none; }
`;
