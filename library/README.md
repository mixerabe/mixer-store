# Library

Everything in the mix on screen, or everywhere, its block by the key `library`. It holds nothing, neither an object's data nor its own: what it lists is Mixer's (`mixer.find`, `mixer.mixes`, `mixer.types`). It's `alone`, an add-on (`"center": false`): the user's Mixer shows it in the bar (`starter.json`), its window drawn on no object, told what's open (`open`). Shown in a panel, it's the panel's object's mix's.

What it lists:
- Where it looks: In the mix on screen (the mix open, or the one the object open is in), all the way down; or Everywhere, the drafts too.
- How it's ordered: by Type, the mixes first, then, everywhere, the drafts (as Inbox), then each object type, those nothing there is of too, each by name; or Recent, the mixes first, then the latest changed.
- What's typed filters it, by name, or by the start of a type's name.

A row opens what it names (`mixer.open`): an object as its type opens it, a mix full screen. A type's header builds the type (`mixer.editType`). New type… is Mixer's menu of the center a type's made of, beside it (`mixer.newType`); Trash, Mixer's Trash, beside it (`mixer.trash`). ↓ from the field goes to the rows, ↑ and ↓ among them, Enter in the field opens the first.

Where it looks, how it's ordered, and what's typed are kept while the page is open (`mixer.remember`).

Its file: `view.html`.
