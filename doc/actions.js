// The Doc block's code. It holds its object's page, a Markdown file of its folder its data names (`file`), and the
// pictures and videos its page shows, files of its folder too (`media`). What its page mentions is what its object links
// to through it, by name, read again whenever the file changes, written here or elsewhere (Claude, with its own tools).
import { readFileSync } from 'node:fs';

const TEXT = ['text/markdown', 'text/plain'];
/** The fonts a page may be given, as its block type's options name them. */
const FONTS = Object.keys(JSON.parse(readFileSync(new URL('./block.json', import.meta.url), 'utf8')).options.text.of);
const mimeOf = (file) => String(file?.type ?? '').split(';')[0].trim().toLowerCase();

/**
 * Whether it may hold what it's to: its data names its page (`{ "file": { "$file": "Plan.md" } }`), Markdown or plain
 * text, and the pictures and videos it shows (`"media": [{ "$file": "Sketch.png" }, …]`), or nothing. Anything else it
 * refuses, saying why, and the engine writes nothing of it.
 */
export function check(data, { files }) {
  const extra = Object.keys(data).filter((key) => !['file', 'media', 'fonts'].includes(key));
  if (extra.length > 0) throw new Error(`It holds its page, { "file": { "$file": "<its name>.md" } }, the pictures and videos it shows, { "media": [{ "$file": "<a name>" }] }, and its page's fonts, { "fonts": { "headings": "serif", "text": "sans" } }, never ${extra.join(', ')}`);
  if (data.fonts !== undefined) {
    const fonts = data.fonts;
    if (fonts === null || typeof fonts !== 'object' || Array.isArray(fonts) || Object.keys(fonts).some((which) => which !== 'headings' && which !== 'text')) {
      throw new Error('Its page\'s fonts are { "headings": "<a font>", "text": "<a font>" }, either or both');
    }
    for (const [which, font] of Object.entries(fonts)) if (!FONTS.includes(font)) throw new Error(`Its ${which} font is one of ${FONTS.join(', ')}`);
  }
  if (data.file !== undefined) {
    const name = data.file?.$file;
    if (typeof name !== 'string') throw new Error('Its page is { "$file": "<its name>.md" }');
    if (files[name] && !TEXT.includes(mimeOf(files[name]))) throw new Error(`Its page is Markdown, and ${name} isn't text`);
  }
  if (data.media !== undefined) {
    if (!Array.isArray(data.media)) throw new Error('What it shows is a list, [{ "$file": "<a name>" }, …]');
    const seen = new Set();
    for (const one of data.media) {
      const name = one?.$file;
      if (typeof name !== 'string' || Object.keys(one).length !== 1) throw new Error('Each picture or video it shows is { "$file": "<its name>" }');
      if (seen.has(name)) throw new Error(`${name} is in its media twice`);
      seen.add(name);
      if (name === data.file?.$file) throw new Error(`${name} is its page, not a picture or video it shows`);
      const file = files[name];
      if (file && !/^(image|video)\//.test(mimeOf(file))) throw new Error(`It shows pictures and videos alone, and ${name} is neither`);
    }
  }
}

/** An object mentioned: its address, written in a link or out. */
const MENTION = /mixer:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;

/**
 * The links a page makes, by name, each a list of the ids of the objects under it, each once, in the order they're
 * mentioned: every object it mentions (`[words](mixer://<id>)`, `<mixer://<id>>`, or `mixer://<id>` written out; never
 * in code, fenced or between backticks, nor in front matter), under Mentioned in; or, mentioned in a line saying a field
 * first (`Evidence:: [The study](mixer://…)`, a list's item, a quote, or a table's cell too), under that field. A link
 * may be named anything, `__proto__` too. A mix's address is no mention: linking to it, it's left out.
 */
export function linksOf(text) {
  const found = Object.create(null);
  const add = (name, words) => {
    for (const [, id] of words.replace(/(`+)[^`].*?\1/g, '').matchAll(MENTION)) {
      const ids = (found[name] ??= []);
      const lower = id.toLowerCase();
      if (!ids.includes(lower)) ids.push(lower);
    }
  };
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (/^---[ \t]*$/.test(lines[0] ?? '')) {
    const end = lines.findIndex((line, at) => at > 0 && /^---[ \t]*$/.test(line));
    if (end > 0) lines = lines.slice(end + 1);
  }
  let fence = null;
  for (const line of lines) {
    const marks = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marks && marks[0] === fence[0] && marks.length >= fence.length) fence = null;
      continue;
    }
    if (marks) {
      fence = marks;
      continue;
    }
    const field = /^\s*(?:>\s*)*(?:[-*+]\s+|\d{1,9}[.)]\s+)?(?:\[[ xX]\]\s+)?([^:`[\]|\n]{1,60}?)::\s/.exec(line);
    add(field ? field[1].trim() : 'Mentioned in', field ? line.slice(field[0].length) : line);
  }
  return found;
}

/**
 * Its file changed, here or elsewhere: what its page mentions, by name, is what it links to, in place of what it linked
 * to; each name it no longer says, it links by no more. Another file of its folder (a picture), it leaves as it is.
 */
export async function fileChanged(data, { name, type }, mixer) {
  if (data.file?.$file !== name) return data;
  let text = '';
  try {
    if (String(type ?? '').startsWith('text/')) text = readFileSync(await mixer.path(name), 'utf8');
  } catch {
    // Gone, it mentions nothing.
  }
  const now = linksOf(text);
  const was = await mixer.links();
  for (const [field, ids] of Object.entries(now)) await mixer.link(field, ids);
  for (const field of Object.keys(was)) if (!Object.hasOwn(now, field)) await mixer.link(field, []);
  return data;
}
