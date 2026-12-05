// The File block's code. It holds one file, which its data names (`file`): what its object type has it hold (its
// option `holds`, of text, PDFs, pictures, audio, video, and other files) is all it takes. What a text file of its
// mentions is what its object links to through it, by name, read again whenever the file changes, written here or
// elsewhere (Claude, with its own tools).
import { readFileSync } from 'node:fs';

/** What a file is, as `holds` says it, by its media type: Markdown and plain text are text. */
export function heldAs(type) {
  const mime = String(type ?? '').split(';')[0].trim().toLowerCase();
  if (mime === 'text/markdown' || mime === 'text/plain') return 'text';
  if (mime === 'application/pdf') return 'pdf';
  for (const kind of ['image', 'audio', 'video']) if (mime.startsWith(`${kind}/`)) return kind;
  return 'other';
}

/** Each kind of file, as it's said: of many, and of one. */
const SAID = { text: ['text', 'text'], pdf: ['PDFs', 'a PDF'], image: ['pictures', 'a picture'], audio: ['audio', 'audio'], video: ['video', 'video'], other: ['other files', 'another kind of file'] };

/**
 * Whether it may hold what it's to: the file its data names, of a kind its object's type has it hold (`holds`), or
 * none. One it may not, it refuses, saying why, and the engine writes nothing of it.
 */
export function check(data, { files, options }) {
  if (data.file === undefined) return;
  const name = data.file?.$file;
  if (typeof name !== 'string') throw new Error('Its file is { "$file": "<its name>" }');
  const file = files[name];
  if (!file) return;
  const holds = Array.isArray(options.holds) ? options.holds : Object.keys(SAID);
  const kind = heldAs(file.type);
  if (holds.includes(kind)) return;
  const of = holds.map((one) => SAID[one]?.[0] ?? one);
  const list = of.length > 1 ? `${of.slice(0, -1).join(', ')} and ${of.at(-1)}` : of[0];
  throw new Error(`It holds ${list} alone, and ${name} is ${SAID[kind][1]}`);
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
 * to; each name it no longer says, it links by no more. A file that isn't text (a PDF, a picture) mentions nothing.
 * Another file of its folder, it leaves as it is.
 */
export async function fileChanged(data, { name, type }, mixer) {
  if (data.file?.$file !== name) return data;
  let text = '';
  try {
    if (String(type ?? '').startsWith('text/') || String(type ?? '').startsWith('application/json')) text = readFileSync(await mixer.path(name), 'utf8');
  } catch {
    // Gone, it mentions nothing.
  }
  const now = linksOf(text);
  const was = await mixer.links();
  for (const [field, ids] of Object.entries(now)) await mixer.link(field, ids);
  for (const field of Object.keys(was)) if (!Object.hasOwn(now, field)) await mixer.link(field, []);
  return data;
}
