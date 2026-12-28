# Design

The boards here are the design source for Material Radicle. They are drawn from the real app in
`ui/src`, use the same page names, controls and sample data, and are meant to be built from.

| Path | What it is |
| --- | --- |
| `canvas/*.dc.html` | One board per file. Each opens in the Design canvas. |
| `canvas/canvas.json` | The index: pages, positions, titles and the note beside each board. |
| `frames/*.webp` | One picture of each board, taken by `tools/render.mjs`. |
| `tools/` | The generator, the preview runtime and the render check. |
| `REHEARSAL.md` | What was looked at, what was fixed and what was not checked. |
| `HANDOFF.md` | Which board maps to which source file, and what is still unbuilt. |

## Change a board

Boards are generated so that all screens share one set of parts. Edit `tools/boards/*.mjs`,
`tools/lib.mjs` or, for the Motion page, `tools/motion-parts.mjs`, then:

```sh
node design/tools/build.mjs            # writes canvas/*.dc.html and canvas.json
node design/tools/render.mjs           # renders every board, checks it, writes frames/
node design/tools/render.mjs Git-Graph # only the named boards
node design/tools/render.mjs --play-dir DIR Motion-Open # also films Replay into contact sheets
```

If someone edits a board by hand on the canvas, copy that change back into `tools/boards/` before
running the generator, because the generator writes the whole file.

## Visual rules

1. **A working tool.** The first thing on a page is the work: a list, a diff, a form. No hero
   banners, no slogans, no illustration, no numbers that lead nowhere. The website board is the only
   marketing surface.
2. **One primary action per screen.** Exactly one filled button. Everything else is tonal, outlined
   or text. The filled button names what happens, for example "Merge into main".
3. **Density.** Page title 28 to 32px, weight 500. Section title 22px. Body 14px. Secondary text 13px, never smaller
   than 12px. List rows are 44 to 52px on a wide screen. Page padding is 22px 24px and the gap
   between panels is 16px.
4. **Touch.** Controls draw at 36 to 40px with a pointer and have a 48px target. On the phone boards
   they draw at 48px.
5. **Google's Material Design 3, with a little glass.** The window tone lies at the back. On it is one
   white sheet with corners of 28px, with the open pages standing on it as browser tabs. Cards are
   filled, one tone darker than the sheet, and their rows are white segments with small gaps, 4px
   corners between them and 16 to 20px at the ends. All of these are solid. Only what opens over the
   page (menus, dialogs, search results) and a bar with content moving under it is slightly
   see-through, one layer at a time. With see-through turned off a screen still looks the same.
6. **Rows keep their columns.** State, title, facts, people, time and actions stay in the same place
   in every list, so the eye can run down one column. Long ids are cut in the middle and copy on
   click.
7. **State is never colour alone.** Every state has a word or a sign as well: `+` and `-` in diffs,
   "Open", "Merged", "Failed".
8. **Destructive actions ask first** and name what is lost. They use the error colour only inside the
   dialog that confirms them.
9. **A control that cannot work says why**, in the line under it.
10. **No plain dropdowns.** Boards are written with `<select>`; `tools/listbox.mjs` turns each into the
    Material list with a search bar and a regular expression switch, the same as the app's own.
11. **Sample data is labelled** "Sample data" in the title bar. Names start with `demo-`, addresses
    use reserved example ranges.
12. **The plain look has none of this.** It is drawn with the browser's own controls and no effects.

## Tokens

Boards use the app's own token names, `--md-sys-color-*`, set on the board root. The accent Tweak
stands in for the seed colour in Settings; containers are mixed from it. The app makes the exact
tones with Material colour utilities (`ui/src/theme.ts`), so small tone differences are expected.

The tokens come from the app's own file, `ui/src/styles/material-tokens.css`: Google's light and dark
roles for the shipped blue, corners, shadows, springs and shapes. `tools/material.mjs` reads it, so a
board and the page built from it cannot drift apart. Sizes and states follow Google's own component
tokens in `@material/web` (`labs/gb`).

| Use | Token |
| --- | --- |
| Behind everything | `--window` |
| Sheet, and rows in a card | `surface`, `--row` |
| Card | `--card` |
| Search bar, code | `--field` |
| Menu, dialog | `--float` with `--frost` and `--lift-2` or `--lift-3` |
| Selected | `--chosen` with `--on-chosen` |
| Primary action | `primary` with `on-primary`, `--glow`, `--sheen` and `--sheen-rim` |
| Added and removed lines | `--add`, `--add-bg`, `--del`, `--del-bg` |
| Icons in a shape, avatars, loading | `--shape-cookie`, `--shape-clover`, `--shape-sunny`, `--shape-soft` |

Type is Google Sans Flex for text, Google Sans Code for ids, commands and code, and Material Symbols Rounded
for icons, the same three families the app ships.

## Tweaks

Every board declares the same three, with the same names and defaults.

| Tweak | Default | Effect |
| --- | --- | --- |
| `accent` | `#0b57d0` | Every accent, container and selected state |
| `motion` | on | Off stops every animation and transition |
| `dark` | off | The dark scheme |

## Motion

Motion explains a change and then stops.

- Lists and panels rise 8px as a page opens, 40ms apart, once.
- Dialogs and sheets grow from where they open.
- Progress moves only while work is running. The dot beside a running node pulses.
- The primary action, and only that one, has a glow that breathes every 2.6 seconds and a sheen that
  crosses it in 2 seconds of a 3.6 second loop. The sheen over the label stays at 16% white so the
  label keeps its contrast; the bright part runs around the rim. A disabled button has neither.
- The Motion page is the source for movement that joins one state to the next: a row becoming a page,
  files changing lists, the commit graph, a change going between peers, and the few big moments.
  Routine movement takes 150 to 350 ms. Only the big moments take longer, and never over a second.
- Every animation starts from an offset and ends at the element's own style, so a board with motion
  off is complete, never empty.
- The `motion` Tweak and the system's reduced motion setting both stop all of it.

## Narrow screens

Page boards are fluid. At 360px the rail becomes a bottom bar, side panels drop under the main
column, toolbars wrap and wide tables scroll inside their own box. The three phone boards show the
places where that is not enough and the layout itself changes.
