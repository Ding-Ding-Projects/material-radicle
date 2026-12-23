<div align="center">

# Material Radicle

**A Material Design 3 client for [Radicle](https://radicle.dev), the peer-to-peer code collaboration stack.**
One web app, shipped four ways: a Docker host, a bootable appliance image, a desktop app, and a landing page.

[![CI](https://github.com/Ding-Ding-Projects/material-radicle/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Ding-Ding-Projects/material-radicle/actions/workflows/ci.yml)

</div>

> [!NOTE]
> This project is new and in active development. The status table below says what works today and
> what does not yet. Material Radicle is an independent client and is not made by the Radicle team.

## Status at a glance

| Part | State |
| --- | --- |
| Web app (`ui/`) | Works: browse a node, repositories, source tree, files, README, commits with diffs, issues, patches with revisions and reviews, peers. Builds and passes its tests in CI. |
| Actions (open issue, comment, react, review, seed) | Written. They run the `rad` tool on the host (`server/`); untested against a live node so far. |
| Docker host | Not published yet. |
| Appliance image | Not published yet. |
| Desktop app (installer and portable) | Not published yet. |
| Landing page | Not published yet. |

## What it does

- **Node home:** node id, alias, state, seeding policy, addresses, a live response-time chart, and the Radicle get-started steps.
- **Repositories:** every repository the node seeds, with plain or regular-expression search, a regex builder, favourites and export to JSON, CSV, Markdown or HTML.
- **Inside a repository:** source tree and files with line numbers, rendered README and Markdown, commit history and full diffs, issues with threaded discussion and reactions, patches with every revision, reviews and the latest diff, and the peers that pushed to it. One click copies the `rad clone` command.
- **Changing things:** open and close issues, comment, react, review patches, seed and stop seeding, connect to a peer. These need a Radicle identity, so they run through the host. In a browser pointed at a public seed the buttons are grey and say why.
- **Built for people:** browser-style tabs, a command palette on <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>, right-click menus with shortcuts, three language modes (English, Hong Kong Cantonese, both), adjustable playfulness, personal wording files, School mode, focus aids, action sounds, narration, schedules, local history and a page that shows what the app is doing right now.
- **Two looks:** the default is Material 3 Expressive with motion. The plain look swaps every component for the system's stock controls, keeps every feature, and uses less memory.

## Run the web app locally

```sh
npm ci
RADICLE_API=http://127.0.0.1:8080 npm run dev -w ui
```

Point `RADICLE_API` at any `radicle-httpd`. With no node, turn on **Settings, Connection, Use demo data**.

## Repository layout

| Folder | What is in it |
| --- | --- |
| `ui/` | The web app (TypeScript, Lit, Material Web components) |
| `server/` | The host server: serves the app, forwards `/api` to `radicle-httpd`, runs allow-listed `rad` actions |
| `.github/workflows/` | CI |

## Licence

MIT, with additional terms (the Dim Sum clause and one clause per protected feature) at the end of the same [LICENSE](LICENSE) file. Radicle itself is a separate project under MIT and Apache 2.0.
