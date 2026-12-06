// The File block's code. It holds files, in order, which its data names (`files`, or, written before it held many, its
// one `file`): of the kinds its object's type has it hold (its option `holds`, of text, PDFs, pictures, audio, video,
// and other files), and no other.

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
 * The names of the files its data holds, in order: `files`, a list of `{ "$file": "<its name>" }`, each once; or, as
 * it was written before it held many, `file`, one. Anything else it refuses, saying why.
 */
export function namesOf(data) {
  if (data.files !== undefined && data.file !== undefined) throw new Error('Its files are `files`, a list: `file` is how it held one before, never with it');
  if (data.file !== undefined) {
    if (typeof data.file?.$file !== 'string') throw new Error('Its file is { "$file": "<its name>" }');
    return [data.file.$file];
  }
  if (data.files === undefined) return [];
  if (!Array.isArray(data.files) || data.files.some((one) => typeof one?.$file !== 'string')) throw new Error('Its files are a list, each { "$file": "<its name>" }');
  const names = data.files.map((one) => one.$file);
  const twice = names.find((name, at) => names.indexOf(name) !== at);
  if (twice !== undefined) throw new Error(`It holds ${twice} twice`);
  return names;
}

/**
 * Whether it may hold what it's to: the files its data names, each of a kind its object's type has it hold (`holds`),
 * or none; and its value, when it says one, saying how many (`{ "count": 2 }`), so finding by it never misses one. One
 * it may not, it refuses, saying why, and the engine writes nothing of it.
 */
export function check(data, { files, options }) {
  const holds = Array.isArray(options.holds) ? options.holds : Object.keys(SAID);
  const names = namesOf(data);
  if (data.value !== undefined) {
    const said = data.value;
    if (typeof said !== 'object' || said === null || Array.isArray(said) || Object.keys(said).some((key) => key !== 'count')) throw new Error('Its value is { "count": <how many files it holds> }');
    if (said.count !== names.length) throw new Error(`Its value says it holds ${said.count}, and it holds ${names.length}: it's { "count": ${names.length} }`);
  }
  for (const name of names) {
    const file = files[name];
    if (!file) continue;
    const kind = heldAs(file.type);
    if (holds.includes(kind)) continue;
    const of = holds.map((one) => SAID[one]?.[0] ?? one);
    const list = of.length > 1 ? `${of.slice(0, -1).join(', ')} and ${of.at(-1)}` : of[0];
    throw new Error(`It holds ${list} alone, and ${name} is ${SAID[kind][1]}`);
  }
}
