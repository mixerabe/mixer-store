# Text

An object's text, written in Markdown (a note's, a claim's, a task's), its block by the key `text`, at `<the object's id>/text`: its data names it, `{ "file": { "$file": "Plan.md" } }`, and the file itself is in its folder, `data/files/<the object's id>/text/`, where Claude reads and changes it with its own tools. It holds its text and nothing else: no other file, no picture of its own, nothing dropped on it. A page that holds files is a Doc's, not its.

It's one column. With no text, it's a page to write on, given the keyboard as its object opens when it's the object's center or in its own window. With text, it's drawn as a page (headings, lists, task boxes that tick, quotes, code, tables, callouts, footnotes, pictures on the web), written in at a click, a letter typed, or Edit, till Done (⌘↩). What's written is kept most of a second after typing stops, and at once when the view is left, or on Escape or ⌘S. Text too large to be given to a view (over 1 MB) is said so, and changed elsewhere.

Its code (`actions.js`):

- `check` refuses anything but its text: data saying more than its `file`, or a file that isn't Markdown or plain text.
- `take` makes its block of text captured into the Inbox (`"takes": ["text"]`), as an object is made of it: the text is its file, named as its view names one it first keeps, after its title, and its object is named after that title.
- `fileChanged` reads what its text mentions (`[words](mixer://<id>)`, `<mixer://<id>>`, or an address written out), and links its object to each, under Mentioned in, or under the field a line says first (`Evidence:: …`), or its front matter's name. A mix is never mentioned: its address is no link, and the page draws it as its words, opening nothing.

It names its object (`"names": true`): while the object is Untitled, after the first line written on its page. So an object made with a Text at its center opens to its page, never to its name.

Its file is named as it's first kept, and never renamed after, however its object is renamed or its first line changed: after its title (its front matter's `title`, or else its first line with words, its Markdown's marks taken off, at most 60 characters, cut at a word), or, with none, its object's name, with `.md` after it (`Plan.md`); a `/` or `\` in it is a `-`, a `.` at its start is left out, and it's at most 190 characters before `.md`.

Its card (`card.html`) draws small an object whose center it is (pinned to a desktop, or in a view, `mixer.card`): the object's name, on two lines at most, then the first lines of its text, read as words (its front matter, comments, and pictures left out, its Markdown's marks and links' addresses taken off, blank lines run together, and a first line saying the object's name left out), as many whole lines as fit. A line tall (64 pixels or less), it's the name alone, on one line. It takes no clicks: what holds it opens it.
