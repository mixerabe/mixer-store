# File

The files an object holds, in order (a receipt's front and back, a memory's photos, a task's attachments), its block by the key `file`, at `<the object's id>/file`: its data names them, `{ "files": [{ "$file": "Front.jpg" }, { "$file": "Back.pdf" }] }`, and the files themselves are in its folder, `data/files/<the object's id>/file/`, where Claude reads and changes them with its own tools. Data written before it held many, `{ "file": { "$file": "Scan.pdf" } }`, is read as a list of one, and written as `files` when it changes. It writes no text: an object's text is its Markdown's.

Its value is how many files it holds, `{ "count": 2 }`, written with them each time they change, so objects are found by it (`file.count > 0`, a task with an attachment). Whoever writes its files writes it too: a value saying another count is refused. Data written before it had one, or written without it, has none, and is found by none: it's written once its files next change.

Big, its object's center or its own window, it shows one file, the one chosen, filling it, as its reader (`reader.js`) draws it: a picture whole, a PDF in the browser's own reader, audio and video to play, text as it's written, a CSV as a table, anything else as its name and size. A picture clicked is zoomed in place, as large as it is (twice what's shown at least), the point clicked under the pointer, scrolled or dragged to see the rest; clicked again, or Escape, it's whole. Under it, its name and size, and Add…, Download, and Remove; and, holding more than one, the strip: each small, in order, the one shown marked, another chosen at a click or with ← and →, and one dragged to another's place moved there. Holding none, it's where files are dropped, or chosen.

Small, in a region of its object, it's the file chosen, small, its name, and how many it holds; clicked, it opens big, in a window of its own (its own address, `mixer.open`). Holding none, it's Add files…. Which one's chosen it remembers while the page is open (`mixer.remember`), its views sharing it.

Files dropped on it (big or small), or chosen, are put in it after those it holds, the first of them chosen, all named in its data at once; one of a kind it doesn't hold is refused, saying so, never sent. A file dropped or chosen keeps its own name (`Scan.pdf`), or, one of its folder's having that name already, the first like it that none has (`Scan 2.pdf`). Remove deletes the one chosen, for good, as anything taken out of a block is, in the same write as its data without it (`mixer.set(data, { files: { [name]: null } })`); the one after it is chosen in its place.

Its option `holds` is what its object's type has it hold, one or more of `text` (Markdown and plain text), `pdf`, `image`, `audio`, `video`, and `other`; all of them when the type says none.

Its code (`actions.js`): `check` refuses data that names its files otherwise than as a list, each once (or as the one `file` of before, never with `files`); a value other than `{ "count": <how many it names> }`; and a file of a kind it doesn't hold, anywhere in the list, so nothing, Claude included, puts a PDF among a memory's photos.

It names its object (`"names": true`): while the object is Untitled, after the first file put in it, when it's its object's center.

Its card (`card.html`) draws small an object whose center it is (pinned to a desktop, or in a view, `mixer.card`): the object's name, on two lines at most, then, as its first file is, the first lines of a text file, read as words; a picture (but a HEIC or HEIF one), filling the rest; or any other file's name and size, and how many more it holds (`Scan.pdf · 1.2 MB · 2 more`). A line tall (64 pixels or less), it's the name alone, on one line. It takes no clicks: what holds it opens it.
