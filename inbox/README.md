# Inbox

The drafts, what's not yet made into something, its block by the key `inbox`. It holds nothing, neither an object's data nor its own: the drafts are Mixer's (`mixer.find({ inbox: true })`). It's `alone`, an add-on (`"center": false`): the user's Mixer shows it in the bar (`starter.json`), its button counting the drafts (`"badge": { "inbox": true }`).

The drafts, the latest changed first, each a row: its icon, its name, the icons of its blocks (when it has more than one), and when it last changed. A row opens it as the window (`mixer.open(id, { window: true })`); its ⋯ files it, Make into… (Mixer's list, `mixer.changeType`), or moves it to the Trash (`mixer.delete`). A draft gone, the keyboard goes to the one in its place.

New is Mixer's menu of what a draft starts with, beside it (`mixer.new`, ⌘⇧I anywhere). Sort with <the space's first agent> starts a chat asking it to file each draft where it's clear what it is and where it goes, and to say why it left the rest: it `uses` the agents (`mixer.agents`), making the chat, showing it in the Agent (`agents.show`), then sending what it asks, so what it says from the start is heard there. It's shown only while there are drafts and an agent.

Opened, the first draft has the keyboard, or, none, New.

Its file: `view.html`.
