// Info's code. Info is a block an object may hold, by the key `info`, keeping what the user says of that object in its
// value: what it is (`about`) and how agents work on it (`instructions`). Each write puts every object's Info's words
// out for agents again, in the agents' folder (MIXER_AGENTS, or else the data folder's `agents`): every about in a part
// always loaded, `always/objects.md`, and each instructions as a skill, `skills/object-….md`, whose first line says
// when it's for. What's said of a mix or a type is Mixer's own, which Mixer puts out itself (`always/info.md`).
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value) => (typeof value === 'string' ? value.trim() : '');
const slug = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'untitled';
const folder = () => process.env.MIXER_AGENTS ?? join(process.env.MIXER_DATA ?? 'data', 'agents');
/** An object as it's named to an agent: of its type ("a Note", "an Idea"), or a custom one. */
const kind = (object) => (object.type === null ? 'a custom object' : `${/^[aeiou]/i.test(object.typeName) ? 'an' : 'a'} ${object.typeName}`);

/**
 * Sets what it says of its object: its `about` or its `instructions` (`field`), to `text`, none taking it off. Then puts
 * every object's Info's words out for agents again.
 */
export async function write(data, { field, text }, mixer) {
  if (field !== 'about' && field !== 'instructions') throw new Error('Info keeps an about and instructions');
  if (text !== undefined && text !== null && typeof text !== 'string') throw new Error('What Info says is some text');
  const value = { ...(plain(data.value) ? data.value : {}) };
  if (words(text)) value[field] = text;
  else delete value[field];
  await out(mixer, value);
  return { ...data, value };
}

/**
 * Writes the agents' folder's files of objects from every object's Info, this one's (its object's, `mixer.id`) as it's
 * about to be (`mine`): its own old ones gone first, names as they are now. An object deleted since is left out.
 */
async function out(mixer, mine) {
  const said = await mixer.find({ where: { info: { op: 'exists' } } });
  // Its own object is among them, written to only now, the first time.
  const objects = said.some((one) => one.id === mixer.id) ? said : [...said, ...(await mixer.find({ ids: [mixer.id] }))];
  const dir = folder();
  mkdirSync(join(dir, 'always'), { recursive: true });
  mkdirSync(join(dir, 'skills'), { recursive: true });
  for (const name of readdirSync(join(dir, 'skills'))) if (name.startsWith('object-')) rmSync(join(dir, 'skills', name), { force: true });
  rmSync(join(dir, 'always', 'objects.md'), { force: true });
  const abouts = [];
  for (const object of objects) {
    const value = object.id === mixer.id ? mine : object.values?.info;
    if (!plain(value)) continue;
    if (words(value.about)) abouts.push(`### ${object.name} (${kind(object)}, ${object.id})\n\n${words(value.about)}`);
    if (words(value.instructions)) {
      writeFileSync(join(dir, 'skills', `object-${slug(object.name)}-${object.id.slice(0, 8)}.md`), `Working on “${object.name}” (${kind(object)}, ${object.id}).\n\n${words(value.instructions)}\n`);
    }
  }
  if (abouts.length === 0) return;
  writeFileSync(join(dir, 'always', 'objects.md'), `${['# Objects', 'What objects of this Mixer are, as its user says.', ...abouts].join('\n\n')}\n`);
}
