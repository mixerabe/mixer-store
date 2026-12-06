# Collection

The objects of one object type, its block by the key `collection`, at `<the object's id>/collection`: each as its card, in a tile of one size, the newest first, opening at a click, or at Enter once Tab reaches it. Its data says which type, by its id, and nothing else: `{ "type": "<the object type's id>" }`. It has no options, actions, or card: what it shows is what a query finds (`mixer.find({ type })`), as it changes, each object drawn by `mixer.card`. Those in the Trash aren't found, and custom objects, of no type, are never shown.

Above the tiles, a line names its type, with its icon, and how many objects are of it. Clicking the type lists the object types to show instead, by name, the one shown checked; the one chosen is its data (`mixer.set`), and Cancel, or Escape, goes back.

With no type in its data, it lists the object types to choose from, as the engine reads them (`GET /api/types`): read again whenever it's given its block (as an object type changes, among other changes) while it lists them, or finds none of its type. None of its type, it says so ("None yet."). Its type deleted, it says so, over the types to choose another from.

As wide as a page, its tiles are 160 by 120 pixels, as many to a line as fit; narrow (350 pixels or less), each is a row, a line tall, its card's icon and name.
