# Info

What's said of an object, its block by the key `info`, at `<the object's id>/info`: what it is (`about`) and how agents work on it (`instructions`), each kept in its value while it says something, `{ "about": "…", "instructions": "…" }`. Mixer keeps what's said of a mix or a type itself; Info keeps it for an object, and writes it out for agents.

Its action `write`, `{ "field": "about" or "instructions", "text" }`, says one: `text`, or, with no words in it (none, or spaces alone), nothing, taking it off. Then it writes every object's Info out for agents again, in the agents' folder (`MIXER_AGENTS`, as the engine gives it): every about into `always/objects.md`, each under its object's name, type, and id, and each instructions into a skill of its own, `skills/object-<its object's name>-<its id's first 8>.md`, whose first line says it's for work on that object. Those it wrote before go first, so an object deleted since is left out, and one renamed is named as it is now. So what's said is changed through `write` (acting on `<the object's id>/info`), never by setting Info's data, which wouldn't write it out.

It's what's open, an object or a mix: what's done to it is done here, as Mixer has no menus. The user's Mixer shows it in every panel, first (`starter.json`), whatever an object's type places; on an object it's that object's block, and beside a mix it's drawn on no object, told the mix (`open`). It keeps no data of its own.

On an object, its view, top to bottom:
- Its object's name, renamed where it is (Enter, or leaving it, keeps it; Escape, the name it had); its type, building it (`mixer.editType`), or, a draft's, Make into… (`mixer.changeType`); and the mix it's in, moving it (`mixer.move`).
- What it is, and How agents work on it: what's typed in one is kept half a second after typing stops, or as it's left, saying Saving…, Saved, or why it wasn't; and it stays as it's typed while what's said changes elsewhere. In its own window, What it is has the keyboard as it opens.
- Its object's blocks, but those shown in every panel, each where it is (Center, Above, Below, Panel, or Closed, in its ⋯): Hide or Show one above or below its center, Add one its type shows only when used, Open one in its panel or its ⋯ (`mixer.show`), and Remove… one its type doesn't place (`mixer.removeBlock`).
- Pinned to: a box for each mix it's in, the nearest first (`mixer.pin`).
- When it was made, and last changed.
- Change type… (a record's), and Move to Trash.

Beside a mix, top to bottom:
- Its name, renamed where it is (`mixer.rename`), and the mix it's in, moving it (`mixer.move`); the root's, the whole space, neither.
- What it is, and How agents work in it, kept as an object's are, Mixer's own (`mixer.say`, set from when it last changed).
- New mix (`mixer.makeMix`), and Move to Trash (never the root's), with everything in it.

With nothing it can tell of open, it says "No object or mix open". What was being typed of one is saved of it before it tells of another.
