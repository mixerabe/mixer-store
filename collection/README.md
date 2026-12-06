# Collection

A view of objects, its block by the key `collection`, at `<the object's id>/collection`: what it shows is a query (its types, its filters, and where it looks), and how it shows them is its layout (rows, tiles, or a board), its columns, its order, and its grouping. A Library is one showing everything; an Inbox, one showing Captures not yet Ready. Each object opens at a click, or at Enter once Tab or ↓ reaches it. Its own object is never among them, and those in the Trash aren't found.

**Three levels.** Its object's type gives it each setting as an option. The viewer changes it within them, kept in its data, unless the type fixes that setting. What's typed in its search is the viewer's alone, never kept.

- **What it shows** (`types`, `where`, `scope`): what the type gives bounds everything it ever shows, and is never shown as something to take off. The viewer narrows within it: to some of those types, with more filters, and, the type looking everywhere, to its own mix.
- **How it shows them** (`layout`, `columns`, `sort`, `group`): what the type gives is where it starts; what the viewer chooses takes its place. Reset gives back the type's.
- **`fixed`** names the settings the viewer can't change, their controls hidden: any of `types`, `where`, `scope`, `layout`, `columns`, `sort`, `group`, and `search`.

## Its options

| Option | What it is |
|---|---|
| `types` | The object types it shows, each by its id or its name (any case); none, every type. |
| `where` | Filters every object it shows meets (below). |
| `scope` | `everywhere` (when it says none), or `mix`: the mix its object is in, all the way down. |
| `layout` | `tiles` (when it says none), `rows`, or `board`. |
| `columns` | What rows show after each object's name, each a value (below). |
| `sort` | A value, then `asc` (when it says none) or `desc`; none, the newest first. |
| `group` | A value its objects are grouped by: a heading over each group, or a board's lanes; none, one group. |
| `fixed` | The settings the viewer can't change (above). |

## Its data

The viewer's settings, each in place of the type's (`layout`, `columns`, `sort`, `group`, `scope`) or narrowing it (`types`, `where`), as the options say them: `{ "types": ["<an object type's id>"], "where": ["properties.Status != Ready"], "layout": "board", "group": "properties.Status" }`. Empty, `{}`, it's as its type has it. Written before it showed more than one type, `{ "type": "<id>" }` is read as `{ "types": ["<id>"] }`, and written as `types` once it changes. It has no actions and no card.

## Values

A value is `name`, `type`, `mix`, `changed`, or `created`, every object's; or one of its blocks' values, by the block's key, then its name there: `properties.Status`, `file.count`. A property pointing at objects is their names.

A filter is a value, an op, and what it's compared with: `properties.Status != Ready`, `file.count > 0`, `properties.Due < 2026-12-31`, `properties.Tags contains work`, `properties.Owner exists`. Its op is one of `=`, `!=`, `<`, `<=`, `>`, `>=`, `contains`, and `exists` and `missing`, which take nothing after; a value alone is `exists`. Values are compared as numbers when both are, else as text, in any case (dates, written `2026-12-05`, in order). A list meets a filter when any of it does. An object with no value at that path never equals anything, and is unequal to everything.

## How it looks

Above what it shows, a line: its search (by name, or a type's name's start), the types shown (a menu of those it may show, to narrow to), the viewer's filters (each taken off at its ✕) and + Filter, how many it shows, where it looks (its mix, or everywhere), its layout, View (its columns, its order, its grouping), and Reset, while the viewer's changed anything. Each is hidden when its setting is fixed.

- **Rows**: a line for each object, its icon and name, then a cell for each column, the columns the Collection's, so every row's line up. A column's heading orders by it, again the other way.
- **Tiles**: each object's card (`mixer.card`), in a tile of one size, 160 by 120 pixels, as many to a line as fit; narrow (350 pixels or less), each is a row, a line tall.
- **Board**: a lane for each value of what it's grouped by, None last, each object's card in its lane. Grouped by a property (`properties.<name>`), a card dragged to another lane sets that property to the lane's value (None, takes it off), through Properties' `set`.

Grouped, each group has a heading, its value and how many; groups are in order of their values, None last. What has no value is last in any order.
