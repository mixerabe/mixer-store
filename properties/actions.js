// The properties' actions. Their value is each property by its name, in order: { "<name>": <its value>, … }. A property
// pointing at objects is kept there as { "$links": "<its name>" }, so it keeps its place, and the objects it points at
// are this block's links by that name, in order: an object deleted takes its link with it, and the property points at
// none.
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const valueOf = (data) => (plain(data?.value) ? data.value : {});
/** Whether a value marks a property pointing at objects: { "$links": "<its name>" }. */
const marked = (value) => plain(value) && typeof value.$links === 'string' && value.$links.trim() !== '';
/** A link's name as it's kept: on one line, its spaces run together, none at its ends. */
const linkName = (name) => name.replace(/\s+/g, ' ').trim();
/** The ids of the objects a value points at, each once: `{ "$object": "<id>" }`, or a list of them; anything else, none. */
function pointedAt(value) {
  const all = Array.isArray(value) ? value : [value];
  if (all.length === 0 || !all.every((one) => plain(one) && typeof one.$object === 'string')) return undefined;
  return [...new Set(all.map((one) => one.$object))];
}

/**
 * Sets one property, `name`, to `value` (where it is, or last), or, `value` null, takes it off: the properties' data
 * after. A value pointing at objects, `{ "$object": "<id>" }` or a list of them, is kept as its marker, the objects
 * linked first, by its name; a property that pointed at objects and no longer does, taken off or set to anything else,
 * no longer links to them.
 */
export async function set(data, { name, value }, mixer) {
  const named = typeof name === 'string' ? name.trim() : '';
  if (named === '') throw new Error('A property is set by its name');
  const had = valueOf(data);
  const was = had[named];
  const { [named]: _, ...rest } = had;
  const ids = pointedAt(value);
  const linked = ids ? linkName(named) : undefined;
  if (ids) await mixer.link(linked, ids);
  // A marker given back as it was read (an agent echoing { "$links": "Owner" }) leaves what it points at as it is.
  const kept = marked(value) && marked(was) && value.$links === was.$links;
  if (marked(was) && was.$links !== linked && !kept) await mixer.link(was.$links, []);
  const after = value === null || value === undefined ? rest : { ...had, [named]: ids ? { $links: linked } : value };
  return { ...(plain(data) ? data : {}), value: after };
}
