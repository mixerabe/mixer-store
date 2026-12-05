# Properties

An object's properties, its block by the key `properties` (a note's, a task's), at `<the object's id>/properties`: its value is each property by its name, in order, `{ "<name>": <its value>, … }`, which is its object's value by that key, as `find` reads it (a note's: `{ "properties.Status": "Draft" }`).

A property pointing at objects keeps `{ "$links": "<its name>" }` in that value, in its place, and the objects it points at are the Properties' links by that name, in order: its object's links through it (`via` `properties`), so what links to an object names the object whose Properties it is. An object deleted takes its link with it, and the property points at none.

Its action `set`, `{ "name", "value" }`, sets one property, where it is or last, to `value`, kept as it's given, or, `value` null, takes it off. A value pointing at objects, `{ "$object": "<an object's id>" }` or a list of them, is kept as its marker, the objects linked by its name; a property that pointed at objects and no longer does no longer links to them. So a property is changed through `set` (acting on `<its object's id>/properties`), never by setting the Properties' data, and neither the marker nor those links are written by hand.

Its option `hide`, a list of property names, is what an object type placing it has it leave out (those another block it places shows): those are kept as they are, and drawn only once one is given a row by name.

Its view draws each value as what it is:

- text, wrapping, a web address with its ↗ after it, opening it in a new tab;
- a number, kept a number;
- yes or no (`true`, `false`), a box; in a property named Done, the text `"true"` or `"false"` too, kept as text till the box is changed;
- a date (`"2026-11-22"`), a date's field, and a date and time (`"2026-11-22T15:30"`), a date and time's: in a property whose name has due or deadline in it (Due, Deadline), red once it's past while the properties aren't done (a Done ticked, or a Status of Done), saying how many days late, or Late the same day;
- a list of texts or numbers, its items apart by commas;
- objects: one, its name as it is now, opening it, changed with its Change (or Backspace on it), and its Add making them two; more, a chip for each, taken off with its ✕ or Backspace, and its Add pointing at one more; none, an empty field, what's typed in it finding an object to point at, `@` or not;
- anything else (an object of fields, or a date that's no day, `"2026-13-40"`), its JSON or its text, kept as it is unless its field is changed; nothing (`null`), empty.

An empty property (`""`) is given the field its name calls for: a date's for a date (Due, Date, Deadline, Birthday, Start date, End date, or a name ending in Date or Due), a box for Done, and text for any other. One added here is given, before that, the field most of the other objects in its object's mix give a property of that name, when it's a box, a date's, or a date and time's; and its text finds an object to point at, `@` or not, when most of them point at objects by that name. Text typed in an empty one is kept a number when it's one (of 15 digits at most), yes or no when it's `true` or `false`, and, its name a list's (Tags, Keywords, Labels, Categories, Topics), a list.

It's as tall as its properties (`"size": "fit"`): in a side, it takes that much of the side's height, never an equal share; anywhere else, it fills its place, scrolling what's past it, so a top or a bottom as tall as what it shows (`"fit"`, in its object type's `sizes`) is as tall as its properties.
