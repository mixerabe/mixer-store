# Store

The store's block types, as Mixer has them, its block by the key `store`, at `<the object's id>/store`: what the Store app shows. It keeps nothing: its data is `{}`, and it has no options, actions, or card. What it shows is what the engine says of the store (`GET /api/store`), read as it's drawn and after each thing it does.

- **At its top**, when the store was last fetched (or why it couldn't be), and Fetch now (`POST /api/store`), which fetches it and takes its updates, as Mixer does by itself every hour.
- **Installed**: each block type installed, its icon, name, and key; its version, the store's when that's another, whether a fork of the user's takes its place, and why it isn't updated, when it isn't; and Uninstall (`DELETE /api/store/<id>`), which the engine refuses while an object type places it or a block of it is kept, saying so.
- **In the store**: every other block type the store has, each with its version, and Install (`POST /api/store/<id>`).

One thing is asked at a time; what the engine refuses is said under the list, in red. A Mixer reading its store in place (this repository's) installs everything in it as it is, and nothing is fetched, installed, or uninstalled: it says so, and offers none of them.

The store has block types alone: object types and apps aren't in it yet.
