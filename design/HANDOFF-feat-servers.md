# Minecraft servers: from board to code

A first part is built: steps 1 to 3 and 5 for Java from the publisher on the host itself, and backup and
restore from step 4. Worlds, the schedule, game rules, add-ons, version changes, Docker and SSH, finding
existing servers, the world generator and whitelist approval are not built. The boards show the plan. Every name, version, size and time on them is
sample data. The sources are in `tools/boards/feat-servers/`, one file for each part.

## Order of work

The most useful part comes first, and each step works on its own.

| Step | What | Boards | Mostly in |
| --- | --- | --- | --- |
| 1 | Version catalogues read to the end, downloads with the publisher's checksum, a matching Java | Server-Create, Server-Guide, Server-Install | `server/src/minecraft/catalogue.mjs` |
| 2 | Running on this PC as a process: start, clean stop, restart, state, log, commands | Server-List, Server-Overview, Server-Console | `server/src/minecraft/run.mjs` |
| 3 | Settings, game rules and network, with a control for every known value | Server-Settings, Server-Rules, Server-Network | one description for each version |
| 4 | Backups, putting one back, worlds, the schedule | Server-Backups, Server-Worlds, Server-Schedule | `server/src/minecraft/backup.mjs` |
| 5 | Players, rights, bans and the whitelist | Server-Players | same |
| 6 | World generator: read the version, choose, draw the area, make it, folder or ZIP | Generator-World, Generator-Flat, Generator-Area, Generator-Run | `server/src/minecraft/world.mjs` |
| 7 | Add-ons: catalogues, install, update, on and off, settings | Addon-Browse, Server-Addons, Addon-Settings | needs steps 1 and 4 |
| 8 | Changing the version, with a backup first and a way back | Server-Version | needs steps 1, 4 and 7 |
| 9 | Docker on this PC, then SSH, then Docker over SSH, and finding existing servers | Server-Targets, Server-Adopt | one adapter for each place |
| 10 | Whitelist approval with a code | Approval-Settings, Approval-Message, Approval-Visitor | last, because it opens a page to strangers |

Phone layouts: Phone-Servers, Phone-Server and Phone-Area. All other boards also fold to 360 px.

## Rules the code has to keep

- The person accepts the Minecraft licence. The app never ticks it, and never starts a server or a world
  run before that.
- Downloads come only from the publisher, only after a press, and are used only when the publisher's
  checksum matches. A version with no server file says so. No copy from anywhere else is used.
- Lists of versions, blocks, biomes, structures and rules come from the chosen version. The short lists
  on the boards are samples and must not be copied into the code.
- Lost connection is not the same as stopped. A second copy is never started while the first may run.
- A program or container that the app did not start is only read until the person takes it over.
- Commands are built from fields and sent as arguments, never through a shell.
- A stop waits for the save. Stopping at once is offered only after 60 seconds.
- Unknown settings stay in the file unchanged. A file that cannot be read is never written.
- A backup is made and checked before a version, a world or an add-on changes.
- The generator asks for at most 256 chunks in one step, writes to a work folder, never over an
  existing name, and compares every file before it says done. 100 by 100 chunks is the start value.
- Approval codes are made by the server for one player on one server, work once, and expire. They are
  not written to a log, an address or the history. The message in the game has no web address.
- Banned players, operators and reserved names can never use a code. When accounts are not checked with
  Mojang, codes are off and the page says why. The same goes for Bedrock.
- The page players open can reach the approval and nothing else.

## Limits to show in the app

| What | Limit |
| --- | --- |
| World kinds, terrain, layers and single structures | Java 1.19 and newer |
| World generator on Bedrock | Not available: the server has no list of its options that an app can read |
| Older Bedrock servers | Only what the download page still offers |
| Add-on settings | Only for an add-on and version with a checked description |
| Docker and SSH | Not tried on a real computer yet. The Server-Targets board says "Not yet" for all four places |

## On the boards only

Export, copy, open folder, and the single commands in the console do nothing on a board. The boards are
in English; every text needs English and written Hong Kong Cantonese when it is built, the page players
open included.

## After the audit of 2026-12-24

Fixed: a world folder setting could point outside what a backup copies; backups followed neither links
nor deeper folders named like logs; player chat could imitate the server's own lines; the container
killed game servers instead of asking them to save.

Still open:

- No real server has run with real Java, and the container stop was not tried in a container.
- The container image has no Java, so servers cannot start there yet.
- A settings file written in an old encoding with accented letters may not survive a save.
- After a host restart a reused process number can leave a server "Not known" until `server.pid` is
  removed by hand.
- A backup is only checked for file count and total size before it is restored, not for each file.
