# Website design handoff

Twelve boards for the Material Radicle website. They are a design, not the shipped site. Nothing here is published, and the live site still has its old pages until someone builds these.

## The idea

Every peer keeps the whole repository. The home page shows one repository open on three peers, hung from one wire, and a patch travels along that wire. The same wire returns in the guide, in the hosting steps and as the contents list of an article. A colour always means a person: Alice is the accent, Bo is orange, Chen is teal. Do not use those colours for anything else.

Pictures of the app are captures of the real app on sample data. Do not redraw the app in HTML and do not add empty windows.

## Boards

| File in `canvas/` | Page | Sizes | Shows |
| --- | --- | --- | --- |
| `Main`, `HomePhone`, `HomeDark` | Home | 1440, 390, 1440 dark | Hero, a patch in three steps, Git, where to run it, feature count, tasks |
| `Docs` | Docs and guide | 1440 | Guides grouped by task, with search |
| `Article`, `ArticlePhone` | Docs and guide | 1440, 390 | One complete guide: contents, app or command line, steps to tick, next steps |
| `Guide` | Docs and guide | 1440 | How a patch travels, step by step, with an offline route |
| `Features` | Features, download and hosting | 1440 | All 85 features with search, filters and state |
| `Download` | Features, download and hosting | 1440 | One question, one file, how to check it |
| `Host` | Features, download and hosting | 1440 | A Docker command that follows your choices |
| `Canvas` | Canvas and settings | 1440 | Every board, from the same list that builds them |
| `Settings` | Canvas and settings | 1440 | Site settings that work on the board |

A frame of each is in `frames/`. Each phone board has the same markup as its desktop board.

## Tokens

They live in `canvas/site.css` on `.mr`. Copy that file; do not retype it.

| Token | Light | Dark |
| --- | --- | --- |
| `--accent` | `#4b45c6`; choices `#0b6a61`, `#b0460a`, `#1f5fae` | same |
| `--primary` | the accent | 56% accent mixed with white in oklab |
| `--on-primary` | `#ffffff` | `#15141f` |
| `--ground` / `--panel` / `--raised` | `#ffffff` / `#f2f2f7` / `#ffffff` | `#121218` / `#1c1c24` / `#24242e` |
| `--ink` / `--muted` | `#15141f` / `#55536a` | `#f1f0f8` / `#b4b2c6` |
| `--line` / `--line-strong` | `#d8d7e2` / `#8a889c` | `#353442` / `#85839a` |
| `--bo` / `--chen` | `#b0460a` / `#0b6a61` | `#ffb68c` / `#7fd6cb` |
| `--good` / `--partial` | `#1c6b3a` / `#9a4a00` | `#8fd6a6` / `#ffbf80` |
| `--night` / `--on-night` | `#15141f` / `#f1f0f8` | `#1c1c24` / `#f1f0f8` |

Easing is `cubic-bezier(.2, 0, 0, 1)`. Hover changes take .2 to .25 s.

## Type

Roboto Flex for text and Roboto Mono for commands. `cqi` is one percent of the page width.

| Role | Below 860 px | From 860 px | Weight, width | Line, spacing |
| --- | --- | --- | --- | --- |
| Home headline `.display` | `clamp(33px, 10.4cqi, 72px)` | `clamp(60px, 7.25cqi, 124px)` | 640, 112% | 1 then .97, -.035em |
| Page title `h1.page` | `clamp(34px, 9cqi, 60px)` | `clamp(52px, 5.4cqi, 88px)` | 640, 110% | 1.04, -.03em |
| Section `h2` | `clamp(30px, 7.6cqi, 44px)` | `clamp(40px, 4.1cqi, 68px)` | 620, 108% | 1.08, -.025em |
| `h3` | 22px | 22px | 620, 104% | 1.25, -.01em |
| Lead | `clamp(18px, 1.6cqi, 23px)` | same | 400 | 1.5 |
| Body, small | 17px, 15px | same | 400 | 1.6, 1.5 |

Headings use `text-wrap: balance`. The page title of the feature list keeps each count and its words together.

## Space and shape

- Side gutter `clamp(20px, 4.45cqi, 88px)`; content at most 1488px wide including gutters.
- Space above and below a section `clamp(72px, 9.5cqi, 144px)`.
- Corners: app windows 18, search builder 20, large panels 28, buttons 26 (16 on hover), form fields 16.
- Controls are at least 44 high, main buttons 52.
- Layout changes at 600, 860, 960, 1020 (full navigation) and 1180. They are container queries, so the page needs no separate phone markup.

## Components and behaviour

- **Header.** One row at every width. Below 1020 the links move into a menu that opens under the header. Close it with the button; the site should also close it with Escape and return focus.
- **One main action.** One filled button in view. Everything else is outlined or a link with an arrow.
- **The wire.** One patch leaves Alice, reaches Bo, then Chen, then rests. The loop lasts 7.5 s. "Pause motion" stops it. Reduced motion and the site's Motion setting stop it and hide the pause button.
- **Search.** Plain text by default. The Regex button opens a builder next to the field with pieces to insert, options and an error message; field and builder share one pattern. Each page has its own. Limit the pattern length and the text it runs on, because a visitor's pattern can be slow.
- **Article.** Ticks are progress and are kept on the device. Contents mark the current heading. Folded on phones. "In the app" and "Command line" switch every step.
- **Features.** The row of marks follows the search and filters. State is shown by shape as well as colour. Generate the list from `docs/FEATURES.md` at build time.
- **Download.** The choice sets the button, the facts and the checksum command. Read names, sizes and dates from the latest `desktop-` and `appliance-` releases at build time; keep the last known values if that fails.
- **Host.** The default command opens the app to the same computer only. "My network" shows the warning. Only letters, numbers, dot, dash and underscore reach the command.
- **Settings.** Language, text size, theme, colour, plain look, motion, reset. Save in the browser. "Automatic" follows the device while the page is open.

The real pages need `<meta name="viewport" content="width=device-width, initial-scale=1">`. The boards do not have it.

## Facts and where they come from

- 85 features, 82 working and 3 in part: `docs/FEATURES.md`. Change the text when the file changes.
- The host has one owner account; the first account registered becomes it (`server/src/auth.mjs`, `docs/articles/sign-in.md`). Keep the warning to create it first.
- Files and sizes: releases `desktop-v0.1.0-59-2c5572d0c4ec` and `appliance-48-d5b5f09ba36c`, both 2026-12-23. MB on the page means 1,048,576 bytes.
- The files are not signed, and the Windows app has not been tried on a real PC.
- Material Radicle Deploy is released with the desktop app. Docker on this computer and over SSH work; its other targets are not built yet, and it has not been tried on a real Windows PC.

## Build and check

```sh
npm ci --ignore-scripts && npm run build -w ui
node design/site/tools/capture-app.mjs       # app pictures into canvas/shots
node design/site/tools/build-boards.mjs      # source/ into canvas/
export DC_RUNTIME=/path/to/support.js        # supplied by the design canvas, not stored here
node design/site/tools/render-boards.mjs --measure   # heights, frames, pictures for the canvas page
node design/site/tools/build-boards.mjs      # again, with the new heights
node design/site/tools/render-boards.mjs --check     # layout at 15 widths, 320 to 1920
node design/site/tools/check-behaviour.mjs   # motion, menu, controls, contrast
```

Edit `source/` and `canvas/site.css`. Never edit a `.dc.html` file; the build replaces it. A new board added to `source/pages/index.mjs` appears on the canvas page by itself.

## Not designed yet

- Every article except "Review a patch". The other guide links open that article on the boards.
- Cantonese text, except on the settings board. The header, search and footer there stay English.
- Wiki pages, a not-found page, and the boards of other pages at 390. All of them were checked at that width.
- The canvas page links to the boards in this folder. Point it to the published canvas when there is one.
