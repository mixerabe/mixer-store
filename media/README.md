# Media

One piece of media, a video or audio, and its player: its block by the key `media`, at `<the object's id>/media`. Its data names it, `{ "file": { "$file": "Troy Achilles.mp4" } }`, and the file itself is in its folder, `data/files/<the object's id>/media/`, where Claude reads and changes it with its own tools (ffmpeg, Whisper). Holding none, its data names none. It holds one at a time: what's many files is a File's.

Big, its object's center or its own window, it's the player, filling it: a video on black, audio as its icon and its name, each with the browser's own controls; Space plays and pauses it, and ← and → go 5 seconds back and on, unless the player has the keyboard. Under it, its name, how long it is, and its size, and Replace…, Download, and Remove. Holding none, it's where one is dropped, or chosen.

Small, in a region of its object, it's a player of its own: the video, small, or audio's icon, played and paused where it is at a click; how far in it is, of how long; and a line to go elsewhere in it. Its name, clicked, opens it big, in a window of its own (its own address, `mixer.open`). Holding none, it's Add a video or audio…. Where it was left is remembered while the page is open (`mixer.remember`).

One dropped on it (big or small), or chosen, is put in it in place of what it held, which is deleted, in the same write (`mixer.set(data, { files: { [old]: null } })`); one of a kind it doesn't hold is refused, saying so, never sent. It keeps its own name, or, its folder having that name already, the first like it that none has (`Clip 2.mp4`). Remove deletes it, for good, as anything taken out of a block is.

Its option `holds` is what its object's type has it hold, `video`, `audio`, or both; both when the type says none.

Its code (`actions.js`): `check` refuses data that names its media otherwise than as one `file`, and a file of a kind it doesn't hold. `take` makes its block of a file captured into the Inbox (`"takes": ["files"]`), as an object is made of it, when what's captured is one video or audio it holds: it holds it, and its object is named after it. Anything else, more than one file or one it doesn't play, it passes on, to the next block that takes files (a File).

It names its object (`"names": true`): while the object is Untitled, after the one put in it, when it's its object's center.

Its card (`card.html`) draws small an object whose center it is (pinned to a desktop, or in a view, `mixer.card`): the object's name, on two lines at most, then a video's first frame, filling the rest, or audio's icon, with how long it is. A line tall (64 pixels or less), it's the name alone, on one line. It takes no clicks: what holds it opens it.
