# File

One file an object holds, its block by the key `file` (a note's text, a receipt's scan), at `<the object's id>/file`: its data names it, `{ "file": { "$file": "Plan.md" } }`, and the file itself is in its folder, `data/files/<the object's id>/file/`, where Claude reads and changes it with its own tools.

It draws its file by its kind. Markdown, plain text, and CSV are read here and written in, in one column: Markdown as a page, a CSV as a table, any other as it's written, each written in at a click, a letter typed, or Edit. Anything else (a PDF, a picture, audio, a video, any other file) is drawn as it is by its reader, `reader.js`, with Download and Replace….

Its option `holds` is what its object's type has it hold, one or more of `text` (Markdown and plain text), `pdf`, `image`, `audio`, `video`, and `other`; all of them when the type says none. Holding text alone (a note's File), it's a page to write on and no more: it never shows a file's name, nor takes a file dropped or chosen. Taking other kinds, it holds none at first: a page to write on with Add a file… under it, when it takes text, or a place to drop one, and Choose a file…, when it doesn't.

Its code (`actions.js`):

- `check` refuses a file of a kind it doesn't hold, so nothing, Claude included, puts a PDF in a note.
- `fileChanged` reads what a text file mentions (`[words](mixer://<id>)`, `<mixer://<id>>`, or an address written out), and links its object to each, under Mentioned in, or under the field a line says first (`Evidence:: …`), or its front matter's name. A file that isn't text mentions nothing. A mix is never mentioned: its address is no link, and the page draws it as its words, opening nothing.

It names its object (`"names": true`): while the object is Untitled, after the first line written on its page, or the name of the file put in it. So an object made with a File at its center opens to its page, never to its name.

Its file is named as it's first kept, and never renamed after, however its object is renamed or its first line changed. Written on its page, it's named after its title (its front matter's `title`, or else its first line with words, its Markdown's marks taken off, at most 60 characters, cut at a word), or, with none, its object's name, with `.md` after it (`Plan.md`): a `/` or `\` in it is a `-`, a `.` at its start is left out, and it's at most 190 characters before `.md`. Dropped on it or chosen, a file keeps its own name (`Scan.pdf`), or, one of its folder's having that name already (the one it replaces, say), the first like it that none has (`Scan 2.pdf`).

Its card (`card.html`) draws small an object whose center it is (pinned to a desktop, or in a view, `mixer.card`): the object's name, on two lines at most, then, as its file is, the first lines of a text file, read as words (its front matter, comments, and pictures left out, its Markdown's marks and links' addresses taken off, blank lines run together, and a first line saying the object's name left out), as many whole lines as fit; a picture (but a HEIC or HEIF one), filling the rest; or any other file's name and size (`Scan.pdf · 1.2 MB`). A line tall (64 pixels or less), it's the name alone, on one line. It takes no clicks: what holds it opens it.
