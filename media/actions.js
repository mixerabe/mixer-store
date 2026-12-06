// The Media block's code. It holds one piece of media, a video or audio, which its data names (`file`): of the kinds
// its object's type has it hold (its option `holds`, video, audio, or both), and nothing else.

/** What a file is, by its media type: video, audio, or neither. */
export function kindOf(type) {
  const mime = String(type ?? '').split(';')[0].trim().toLowerCase();
  for (const kind of ['video', 'audio']) if (mime.startsWith(`${kind}/`)) return kind;
  return 'other';
}

/** Each kind, as it's said: of one. */
const SAID = { video: 'a video', audio: 'audio', other: 'neither video nor audio' };

/** The name of the file its data holds (`file`, `{ "$file": "<its name>" }`), or null, holding none; anything else it refuses, saying why. */
export function nameOf(data) {
  if (data.file === undefined || data.file === null) return null;
  if (typeof data.file?.$file !== 'string') throw new Error('Its media is `file`, { "$file": "<its name>" }: one file');
  return data.file.$file;
}

/** The kinds its object's type has it hold: both, when it says none. */
const holdsOf = (options) => (Array.isArray(options?.holds) && options.holds.length > 0 ? options.holds : ['video', 'audio']);

/** Why a file of this media type isn't one it holds, or nothing. */
function refusal(name, type, options) {
  const holds = holdsOf(options);
  const kind = kindOf(type);
  if (holds.includes(kind)) return null;
  const said = holds.length > 1 ? 'video and audio' : holds[0] === 'video' ? 'video' : 'audio';
  return `It plays ${said} alone, and ${name} is ${SAID[kind]}`;
}

/**
 * Makes its block of what's captured into the Inbox (`files`): one video or audio, which it holds, its object named
 * after it. Anything else (more than one file, or one it doesn't play) it passes on, saying why.
 */
export function take({ files }, { options }) {
  if (files.length !== 1) throw new Error(`It plays one file, and ${files.length} are captured`);
  const [one] = files;
  const why = refusal(one.name, one.type, options);
  if (why) throw new Error(why);
  return { data: { file: { $file: one.name } }, name: one.name.replace(/\.[^.]+$/, '') || one.name };
}

/** Whether it may hold what it's to: one file, of a kind its object's type has it hold, or none. */
export function check(data, { files, options }) {
  const name = nameOf(data);
  if (name === null) return;
  const file = files[name];
  if (!file) return;
  const why = refusal(name, file.type, options);
  if (why) throw new Error(why);
}
