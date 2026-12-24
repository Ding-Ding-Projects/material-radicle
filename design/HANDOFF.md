# Design handoff

60 boards on 17 pages. They are drawings to build from. Nothing on them is evidence that a feature
works in the app.

## State

- The boards are generated and saved here. They have not been published to the Design canvas.
- They were checked with `tools/preview-runtime.js`, a small stand-in for the canvas runtime. The
  real `support.js` is supplied by the canvas and has not run these files yet.
- `canvas/canvas.json` was checked: every board has a page and a note, no board or note overlaps
  another, and every link between boards points to a board that exists.

## Publish

1. Run `node design/tools/build.mjs`, then `node design/tools/render.mjs`. Both must finish clean.
2. Upload `canvas/*.dc.html` and `canvas/canvas.json` to the project folder of the canvas. Leave
   `support.js` alone. Remove boards that are no longer in `canvas.json`; the names changed.
3. Open the canvas. On one board from each page, change the accent, turn motion off and turn dark on.
4. Choose a button that opens something, for example Reset in Settings under Data and history.

## Build order

1. **Accounts and tokens first.** Create the owner account, Sign in and Connect to a host all need a
   server that knows who is asking. Today anyone who can open the address can act with the host's
   identity.
2. **Shell.** New tab catalog, the bell, and the phone bar with its More sheet. Every page uses them.
3. **Patches and Git.** Inline comments, hunk staging, the conflict resolver and merging.
4. **Seeding, follows and the rest.**

## Rules that are easy to miss

- Check Radicle's real output before building a parser. The peer, routing and event lists on the
  boards are samples; the two-node test printed nothing for sessions and routing.
- Radicle has `rad block` but no command to undo it. The dialog says so. Keep that sentence.
- Clearing the inbox deletes for good. It must ask first.
- How a patch closes after a rebase is not confirmed. Merge-Patch assumes it is closed by hand.
- `--add`, `--del` and their backgrounds must keep a sign as well as a colour.

## Boards and source files

### Home

Boards: `tools/boards/home.mjs`. Build in: ui/src/views/home.ts.

| Board | Still unbuilt |
| --- | --- |
| Main | The node card, the response chart and pinned repositories exist. The Needs you list, sync state per repository and the disk line are new. |
| Plain-Look | The plain look exists in Settings. The new Needs you list has to be added to it as well. |

### Access

Boards: `tools/boards/access.mjs`. Build in: server/src/server.mjs, ui/src/onboarding.ts, ui/src/views/signin.ts, ui/src/views/connect.ts.

| Board | Still unbuilt |
| --- | --- |
| Create-Owner | Host accounts exist: the first account registered owns the host, with no other code to type. The page on the board is not rebuilt line for line. |
| Sign-In | User name and password sign in exists. Passkeys are not built. |
| Connect-Host | Saved hosts, adding, testing and signing in exist on the Hosts page. The step by step check is not built. |
| Onboarding | The four steps exist. The check of the chosen host inside step 2 and picking up at the step you left are new. |

### Hosting

Boards: `tools/boards/hosting.mjs`. Build in: the container and appliance build files, server/src/server.mjs.

| Board | Still unbuilt |
| --- | --- |
| Start-Docker | The command itself works today. The form that writes it and the page that waits for the host are new. |
| Docker-Host | The host reports health to Docker today. This page, disk use, the log view and update notices are new. The app cannot replace its own container, so updating stays a command. |
| Appliance | The images and the console address exist. The status lines on the console and updating the image in place are new. |
| Installer | The installer installs without questions and starts the app. The window with progress and the result is new. It has not been run on a real Windows PC yet. |

### Navigation

Boards: `tools/boards/navigation.mjs`. Build in: ui/src/shell.ts, ui/src/palette.ts, ui/src/views/confusion.ts.

| Board | Still unbuilt |
| --- | --- |
| New-Tab-Catalog | The plus button opens every tab at once today. This dialog, its search and opening a setting in its own tab are new. |
| Command-Palette | The palette and its keyboard use exist. Filters by kind and results from inside repositories are new. |
| Regex-Builder | A short list of pieces exists beside the search boxes. The live test, capture groups, explanation, time limit and saved patterns are new. |
| Confusion | The page and its five sections exist. Putting the fix on the problem itself, and cancelling a job on the host, are new. |

### Repositories

Boards: `tools/boards/repositories.mjs`. Build in: ui/src/views/repos.ts, ui/src/views/repo.ts.

| Board | Still unbuilt |
| --- | --- |
| Repositories | Search, Regex, filters, favourites and export exist, as cards. The table with sync state and work on several repositories at once is new. |
| Source | Tree, file view, README and commits exist. Blame beside the code, search inside files and links to a range of lines are new here. |
| Repository-Network | Sync, fetch, announce, remove and the raw command output exist. The table read from sync status is new. |

### Patches

Boards: `tools/boards/patches.mjs`. Build in: ui/src/views/repo.ts.

| Board | Still unbuilt |
| --- | --- |
| Patches | List, state filters and search exist. The review summary per row, sorting and acting on several patches at once are new. |
| Patch-Review | Comments, reviews and state changes exist. One time line that mixes revisions, reviews and comments, and the merge check on the right, are new. |
| Patch-Revision-Diff | Only the latest diff is shown today, in one column. Comparing revisions, comments on lines, viewed marks and side by side are new. |
| Merge-Patch | All of it. Today you check the patch out in Git, merge there and push. The commands shown are the ones that replace those steps. |

### Git

Boards: `tools/boards/git.mjs`. Build in: ui/src/views/git.ts.

| Board | Still unbuilt |
| --- | --- |
| Git | Changes, staging whole files, commit, fetch, pull and push exist. The diff beside the list and the subject counter are new. |
| Git-Graph | The lane graph, cherry-pick and revert exist. The detail panel beside it, filters and showing how many peers have a commit are new. |
| Hunk-Staging | All of it. Only whole files can be staged today. It needs a host action that applies a chosen part of a diff to the index. |
| Conflict-Resolver | All of it. Today the app names the conflict and offers Abort merge. The files are edited by hand. |
| Cheap-LFS | The table, pinning and restoring exist. Progress while restoring, checking all files and space used are new. |

### Network

Boards: `tools/boards/network.mjs`. Build in: ui/src/views/node.ts, ui/src/views/cli.ts.

| Board | Still unbuilt |
| --- | --- |
| Network | Status, connect, start and stop exist; peers are shown as raw command output. The table and the address check while typing are new. With no peers, rad node sessions prints nothing, so its columns still need a look at real output. |
| Seeding-Policies | Seed, stop, follow, unfollow and block exist as single buttons. This page and choosing the scope are new. This Radicle version has no unblock command, so that button is off until a safe way is known. |
| Node-Tools | Each command exists as its own panel. One list with one output area, filtering the log and Follow are new. |

### People

Boards: `tools/boards/people.mjs`. Build in: ui/src/views/user.ts, ui/src/views/repo.ts.

| Board | Still unbuilt |
| --- | --- |
| Inbox | The inbox list and clearing exist. Grouping by repository, filters and marking one item unread are new; Radicle has no command to mark an item unread, so that would be kept by the app. |
| Notification-Centre | All of it. Messages appear at the bottom for a few seconds today and are then gone. The bell and its count in the title bar are new as well. The bell counts only what failed or needs you, and the list keeps 7 days on this device. |
| Issues | List, detail, comments and reactions exist as separate pages. The two beside each other and filters by label and person are new. |
| Issue-Edit | Editing text, labels, people and deleting exist inside a folded section. One form with a preview and a warning before leaving unsaved text is new. |
| Identity | The facts exist as command output. Repositories where you are a delegate and your recent work are new. How to rename an identity that already exists has not been checked against the installed Radicle version. |
| People | Look up, follow, unfollow and block exist. The list with details beside it and private notes are new. |
| Identity-Tools | The document and its history are shown as command output. Proposing, accepting and rejecting a change from a form is new. |

### Settings

Boards: `tools/boards/settings.mjs`. Build in: ui/src/settings.ts, ui/src/views/settings.ts.

| Board | Still unbuilt |
| --- | --- |
| Settings | Built: one section at a time, the current one marked, one line of help and an info button on every row, undo on changed rows only, search in the page header with a count and a clear button, import and export, the phone section picker, and the Motion page. Differences from the board: the theme colour row also has the system colour well, and the section search counts show zero for sections with no match. |
| Settings-Quick-Add | Built: the address entry on the error page, Help and Confusion writes the same value as Settings. |

### Phone

Boards: `tools/boards/phone.mjs`. Build in: ui/src/shell.ts, ui/src/styles.

| Board | Still unbuilt |
| --- | --- |
| Phone-Navigation | Today all 11 pages sit in a bottom bar that scrolls sideways, and the tab strip stays at the top. The More sheet with the tabs in it is new. |
| Phone-Patch | Patches work on a narrow screen today, with side panels below. Wrapped diff lines, comments on a line and the review sheet are new. Pressing a line does nothing on this board. |
| Phone-Git | All Git actions are reachable on a phone today, further down one long page. This order and the fixed commit bar are new. |

### Motion

Boards: `tools/boards/motion.mjs`, `tools/boards/motion-live.mjs`, with the shared movement code in
`tools/motion-parts.mjs`. Build in: ui/src/motion-model.ts (kinds, labels, previews), a new
ui/src/motion.ts for the movement itself, ui/src/router.ts, tabs.ts and shell.ts for opening pages and
tabs, and the views named on each board.

The strip under each board is the specification: when a movement starts, its kind, length, delay,
curve and what changes. The two phone boards hold it behind Timings.

| Board | Still unbuilt |
| --- | --- |
| Motion-Open | The pressed row becoming the heading of its page, and Back doing the reverse. |
| Motion-Tabs | Pages that slide in the direction of travel and markers that glide. |
| Motion-Staging | A file moving between lists, files becoming a commit, undo bringing a file back. |
| Motion-Lists | Rows gliding when a list is sorted, filtered, added to or shortened. |
| Motion-Grow | Dialogs, menus and sheets that grow from their control and go back into it. |
| Motion-Graph | Lines that follow their commits, two lines joining, labels that move. |
| Motion-Network | The map and every movement on it. It needs one event for each peer from `rad sync`. |
| Motion-Loading | Outlines, the smooth bar and rolling numbers. |
| Motion-Moments | Published, online, first account, merged and failed. Uses the existing Results kind. |
| Motion-Phone-Open, Motion-Phone-Sheet | The phone versions. Following a finger is not drawn. |

Six kinds are new in the animation editor. Each needs its label in both languages and a preview.

| Kind | English | Cantonese | Length | Curve |
| --- | --- | --- | --- | --- |
| `open` | Opening a page | 打開一頁 | 320 ms, Back 280 ms | Emphasized |
| `glide` | Rows finding their place | 項目移位 | 260 ms, 320 ms between lists | Standard, Emphasized between lists |
| `counts` | Numbers | 數字轉動 | 200 ms | Standard |
| `graph` | Commit graph | 提交圖線 | 520 ms | Standard |
| `travel` | Between nodes | 節點之間傳送 | 520 ms | Emphasized |
| `reveal` | Outline to content | 載入完成 | 200 ms | Standard |

Notes for building:

- Opening a page should use the View Transitions API, with names set only on the pressed row and the
  new heading. The boards measure and move elements themselves instead. Without the API, change the
  page at once and fade it in.
- Every movement starts from where the thing is drawn now, so a second press in the middle never
  jumps. The state changes first; the movement never holds back a press.
- Move only rows on the screen. Rows outside it change place at once.
- Only position, size and opacity move. Graph lines are the one exception, drawn by dash offset.
- With motion off, reduced motion or Low stimulation, skip the movement and set the end state.

### Website

Boards: `tools/boards/website.mjs`. Build in: the public site.

| Board | Still unbuilt |
| --- | --- |
| Website | The site exists with the same text and a longer opening. This order, the picture of the app and the table of what works where are new. The picture area must be filled with a capture of the real app, not this drawing. |
| Website-Plain-Look | The site has a plain stylesheet already. The new order and the table have to be added to it. |
