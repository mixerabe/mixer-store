# Agent

Chats with the space's agents, beside whatever's open, its block by the key `agent`. It holds nothing, neither an object's data nor its own: the agents and their chats are Mixer's (the engine's `agent/`), never objects, and a chat is the same wherever it's shown. It's `alone`, and it `uses` `agents`: shown in every panel (the user's Mixer puts it there, after Info, `starter.json`) or in the bar, it's drawn on no object beside a mix, or in the bar's window, told what's open (`open`); and it's given `mixer.agents`, which a block type that doesn't say it uses them never is.

Its views:
- A chat: what was said, streamed as it comes (Markdown, escaped, `markdown.js`: no HTML of its own is ever drawn); each turn's steps and thoughts, folded, a step opened showing what it was given and what it gave back; the objects the turn changed, each opening it; what the turn asks of the user, as cards over the composer (a permission, Allow or Deny, saying why; questions, each answered by its options or in words; a plan, Approve or Keep planning, saying what to change); and what's waiting its turn, each taken back with ✕. Its head: ☰ the chats, its title (renamed where it is), ＋ a new chat (the agent chosen in a menu when there's more than one), and ⋯ (Rename…, Delete…, asked once more: it's for good).
- The chats, the latest first, filtered by title or agent, each saying whether it asks something, works, stopped before it finished, or is new since it was looked at; Agents… under them.
- The agents, each its model, effort, and the mode its chats start in; an agent's name, instructions, model, effort, and mode, kept as each is changed; New agent, and Delete… (never a space's last; its chats are kept).

The composer: Enter sends (Shift-Enter a new line); while a turn runs, it's queued, sent once the turn ends; ■ stops it. Files attached (📎), pasted, or dropped on it are sent with the message, each a chip till then, taken out with ✕. @ mentions an object, found by its name (`mixer.find`), sent as a link to it (`[name](mixer://<id>)`). What's open beside it, an object (its own object, in a panel; the object open, beside a mix or in the bar's window), is what a message is about, a chip over what's typed, said after it as a link unless the message links it already, or taken out with ✕ till something else is open. Under it, how the chat works: its mode, its model, and its effort, and how much of what it can keep in mind is used.

Its modes:
- Ask: it asks before it changes anything.
- Act: it changes things as it goes; only what can't be undone asks first.
- Plan: it changes nothing till its plan is approved.

Where it is (a chat, the new one, the chats, the agents, an agent) is kept for the browser's tab, in `sessionStorage['mixer.agent.chat']` (a chat's id, `new`, `chats`, `agents`, `agent:<id>`, or `agent:new`), and what's typed in a chat and not sent in `sessionStorage['mixer.agent.draft.<its id, or new>']`: every copy of it (another panel, the bar's window) shows the same, follows it as it changes, and shows it again as it's drawn again. Files to send stay with the page they were given to. The shell, to show a chat (Sort with, from the Inbox), writes its id there and tells it `show`.

What it asks of Mixer, `mixer.agents`:
- `call(method, path, body)`: the engine's agents' API, `/api/agent<path>` (`/chats`, `/chats/<id>`, `/chats/<id>/messages`, `/chats/<id>/answer/<ask>`, `/chats/<id>/stop`, `/agents`, `/agents/<id>`, `/models`), settling with what it answers, or failing saying why.
- `upload(chat, file, name)`: a file sent to a chat, settling with the name it's kept by there.
- `listen(listener)`: what the engine tells as it comes (`list`; and of a chat, `item`, `delta`, `status`), and `{ kind: "open" }`, the shell following anew (Mixer restarted), when it reads the chats, and the chat shown, again; and `{ kind: "show", chat }`, a chat to show.

It opens objects (`mixer.open`), and draws its menus, and what it asks once more, in its page. The page given the keyboard (⌘J, ✦), the composer has it; Escape closes the @ list or a menu, and is the shell's otherwise. A chat shown when a turn ends, or as its page is looked at again, is seen.

Its files: `view.html` (its page, and how it looks), `chat.js` (everything it does), and `markdown.js`.
