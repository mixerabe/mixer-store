// The Text block's code. It holds its object's text, a Markdown file of its folder its data names (`file`), and
// nothing else. What its text mentions is what its object links to through it, by name, read again whenever the file
// changes, written here or elsewhere (Claude, with its own tools).
import { readFileSync } from 'node:fs';

/**
 * Whether it may hold what it's to: its data names its text (`{ "file": { "$file": "Plan.md" } }`) or nothing, and
 * that file is text (Markdown, or plain text). Anything else it refuses, saying why, and the engine writes nothing of it.
 */
export function check(data, { files }) {
  const extra = Object.keys(data).filter((key) => key !== 'file');
  if (extra.length > 0) throw new Error(`It holds its text alone, { "file": { "$file": "<its name>.md" } }, never ${extra.join(', ')}`);
  if (data.file === undefined) return;
  const name = data.file?.$file;
  if (typeof name !== 'string') throw new Error('Its text is { "$file": "<its name>.md" }');
  const file = files[name];
  if (!file) return;
  const mime = String(file.type ?? '').split(';')[0].trim().toLowerCase();
  if (mime !== 'text/markdown' && mime !== 'text/plain') throw new Error(`It holds text alone, and ${name} isn't text`);
}

/**
 * Makes its block of what's captured into the Inbox (`text`): its text, as its file, named after its title, as its view
 * names a file it first keeps (`Call the bank.md`), its object named after it too.
 */
export function take({ text }) {
  const title = titleOf(String(text ?? ''));
  const name = `${title.replace(/[/\\]/g, '-').replace(/^\.+/, '').trim().slice(0, 190) || 'Untitled'}.md`;
  return { data: { file: { $file: name } }, files: { [name]: text }, ...(title ? { name: title } : {}) };
}

const FENCE = /^\s*(```|~~~)/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const UNDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
/** Text without its comments (`%%…%%`, `<!-- … -->`), which aren't shown; code between backticks kept as it is. */
const uncomment = (text) => text.replace(/(`+)[^`][\s\S]*?\1|%%[\s\S]*?(?:%%|$)|<!--[\s\S]*?-->/g, (found, ticks) => (ticks ? found : ''));

/**
 * The name a text gives, as its view gives it: its front matter's title, or its first line of words (not code, a rule,
 * or a table's line), without Markdown's marks, at most 60 characters, cut between words; with no words, ''.
 */
export function titleOf(text) {
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  const end = lines[0].trim() === '---' ? lines.indexOf('---', 1) : -1;
  const titled = end > 0 && lines.slice(1, end).map((line) => /^title:\s*(.+)$/i.exec(line)?.[1]).find(Boolean);
  if (end > 0) lines = titled ? [titled.replace(/^(["'])(.*)\1$/, '$2')] : lines.slice(end + 1);
  let fenced = false;
  const prose = uncomment(lines.filter((line) => (FENCE.test(line) ? ((fenced = !fenced), false) : !fenced)).join('\n')).split('\n');
  const CALLOUT = /^\[![\w-]+\][+-]?\s*/;
  const worded = (line) => line.trim() && !FENCE.test(line) && !RULE.test(line) && !UNDER.test(line) && line.replace(/^\s*>\s*/, '').replace(CALLOUT, '').trim();
  const first = prose.find(worded) ?? lines.find(worded) ?? '';
  let words = first.replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+)?/, '').replace(CALLOUT, '').replace(/\[\^[^\]\s]+\]/g, '').replace(/[*_`~#]/g, '').replace(/\s+/g, ' ').trim();
  if (words.length > 60) words = words.slice(0, 61).replace(/\s+\S*$/, '') || words.slice(0, 60);
  return words.replace(/[.\s]+$/, '');
}

/** An object mentioned: its address, written in a link or out. */
const MENTION = /mixer:\/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;

/**
 * The links a text makes, by name, each a list of the ids of the objects under it, each once, in the order they're
 * mentioned: every object it mentions (`[words](mixer://<id>)`, `<mixer://<id>>`, or `mixer://<id>` written out; never
 * in code, fenced or between backticks), under Mentioned in; or, mentioned in a line saying a field first, as Obsidian's
 * Dataview writes one (`Evidence:: [The study](mixer://…)`, a list's item or a quote too), under that field; or, in its
 * front matter, under the name its line gives (`Evidence: …`). A link may be named anything, `__proto__` too. A mix's
 * address is no mention: linking to it, it's left out.
 */
export function linksOf(text) {
  const found = Object.create(null);
  const add = (name, words) => {
    for (const [, id] of words.replace(/(`+)[^`].*?\1/g, '').matchAll(MENTION)) {
      const ids = (found[name] ??= []);
      if (!ids.includes(id)) ids.push(id);
    }
  };
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const front = lines[0]?.trim() === '---' ? lines.indexOf('---', 1) : -1;
  let fence = null;
  for (const [i, line] of lines.entries()) {
    if (i <= front) {
      const field = i > 0 && i < front ? /^([^:#\s][^:]{0,59}?):\s/.exec(line) : null;
      if (field) add(field[1].trim(), line.slice(field[0].length));
      continue;
    }
    const marks = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marks && marks[0] === fence[0] && marks.length >= fence.length) fence = null;
      continue;
    }
    if (marks) {
      fence = marks;
      continue;
    }
    const field = /^\s*(?:>\s*)*(?:[-*+]\s+|\d{1,9}[.)]\s+)?([^:`[\]\n]{1,60}?)::\s/.exec(line);
    add(field ? field[1].trim() : 'Mentioned in', field ? line.slice(field[0].length) : line);
  }
  return found;
}

/**
 * Its file changed, here or elsewhere: what its text mentions, by name, is what it links to, in place of what it linked
 * to; each name it no longer says, it links by no more. Another file of its folder, it leaves as it is.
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
