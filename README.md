<div align="center">

# Material Radicle

[Sync, publish encrypted files and restore from one file](docs/sharing-recovery.md)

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
| Web app (`ui/`) | Works: node home, repositories, source with a branch and peer switcher, files, README, commits with diffs, issues, patches with revisions, reviews and inline review notes, peers, people, activity, watch. CI builds and tests it on every push. |
| Actions (issues, patches, seeding, sync, follow, block, node tools) | Run the `rad` tool on the host through an allow-list (`server/src/bridge.mjs`). Checked by tests and by a live test with two real Radicle nodes on an isolated network. |
| Git in the GUI | Status, staging, commit, branches, graph, merge, rebase, stash, tags, cherry-pick, revert, blame, compare, worktrees, submodules, push to Radicle, rad init and peer remotes. Tested against real Git. |
| Cheap LFS | Pins large files into a store on the host and leaves a `desktop-material/cheap-lfs/v1` pointer; restores only after the SHA-256 matches. Tested. |
| [Docker host](#run-the-docker-host) | Works. CI starts the image and waits until the real Radicle node answers through the app before pushing `ghcr.io/ding-ding-projects/material-radicle`. |
| Appliance image | Works. CI boots the qcow2 under KVM, waits until the real Radicle node answers through the app (about a minute), then publishes the qcow2 and a raw `.img.zst` for USB sticks. |
| Desktop app | Squirrel.Windows installer and portable exe published by CI on every push to `main`, built with `build-installer.bat`. Not yet installed and opened on a real Windows PC. Radicle has no Windows node, so on Windows point it at a node such as the Docker host. |
| Website (`site/`, `scripts/site/`) | Live at [ding-ding-projects.github.io/material-radicle](https://ding-ding-projects.github.io/material-radicle/), with the documentation, the wiki pages and the demo app. |
| Phone apps | [docs/phone-apps.md](docs/phone-apps.md): Android and iOS apps that connect to your host, with an encrypted Storage. [Newest build](https://github.com/Ding-Ding-Projects/material-radicle/releases/tag/phone-latest), tried in an emulator and a simulator, not yet on a real phone. |
| Feature checklist | [docs/FEATURES.md](docs/FEATURES.md): every upstream Radicle feature with app and design state. |

## Run the Docker host

```sh
docker run -d --name material-radicle -p 8080:8080 -p 8776:8776 -v radicle-home:/radicle ghcr.io/ding-ding-projects/material-radicle:latest
```

Open http://localhost:8080. Port 8776 lets other Radicle nodes reach yours. The image includes Java for game servers: add `-p 25565:25565` when players should reach a Minecraft server made in the app.

### Sign-in

The web app listens on your network, so actions need an account. **The first account registered owns the host.** There is no setup code, so open the Account page and create it right after the first start.

- Passwords are stored with scrypt in `material-radicle/owner.json` under `RAD_HOME` (or in `DATA_DIR` if set), readable only by the host's user.
- Sessions last up to seven days, end after a day without use, and end when the host restarts.
- Reading repositories, issues and patches stays public until the owner turns on **Require sign-in to read**.
- Behind a reverse proxy that changes the `Host` header, list the public addresses in `ALLOWED_ORIGINS` (comma separated), and have the proxy send `X-Forwarded-Proto: https` so the cookie is marked Secure.
- Sign-in attempts are limited per client address. Behind a reverse proxy all clients share the proxy's address.
- Forgot the password? Delete `owner.json` on the host and register again.
- Use https, or a network you trust: over plain http the password is not encrypted on the way.

The desktop app can use this computer or any such host (the Hosts page), and can start one here with Docker. It keeps sessions in memory only, so you sign in again after restarting it.

On Windows with Docker Desktop, `host.bat` does the same with `docker/docker-compose.yml`: it pulls the published image, starts it, waits until the node answers and prints the network link. `host.bat --detached` returns after the check, `host.bat --logs` follows the logs and leaves the containers running, and a double click shows a key menu.

## Deploy with one click

**Material Radicle Deploy** ([deployer/](deployer/README.md)) is a separate Windows app. Choose a target, review what will be created, and get back a link that was checked. Docker on this computer, Docker on another machine over your own `ssh`, VMware and VirtualBox are built, and two AWS targets (a container service and a virtual machine) are built but have only run against a stand-in AWS command line. The USB drive and Raspberry Pi targets are built but have never written a real disk, and the Raspberry Pi image has not been built or published yet. Everything is tested with stand-in tools, and no real deployment has been made with it yet.

## Build on Windows

```bat
.\build.bat --run
```

`build.bat` fetches a pinned, checksum-verified Node into your user folder, installs packages, runs the tests, builds both desktop apps and, with `--run`, starts the client after a good build. `build-installer.bat` builds the Squirrel.Windows installer and the portable exe of each app and prints their SHA-256; with `--no-publish` it stops there, otherwise it makes a GitHub release from a clean, pushed checkout. Both accept `/s` for a silent run.

## What it does

- **Node home:** node id, alias, state, seeding policy, addresses, a live response-time chart, and the Radicle get-started steps.
- **Repositories:** every repository the node seeds, with plain or regular-expression search, a regex builder, favourites and export to JSON, CSV, Markdown or HTML.
- **Inside a repository:** source tree and files with line numbers, rendered README and Markdown, commit history and full diffs, issues with threaded discussion and reactions, patches with every revision, reviews and the latest diff, and the peers that pushed to it. One click copies the `rad clone` command.
- **Changing things:** open and close issues, comment, react, review patches, seed and stop seeding, connect to a peer. These need a Radicle identity, so they run through the host. In a browser pointed at a public seed the buttons are grey and say why.
- **Minecraft servers (first part):** make a Java server on your host, fetch the publisher's file with its checksum checked, accept the licence yourself, then run it, use its console, change settings, manage players and back it up. It has been tested with a stand-in for Java; no real server has been started with it yet.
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
| `server/` | The host server: serves the app, forwards `/api` to `radicle-httpd`, runs allow-listed `rad` and Git actions and Cheap LFS |
| `desktop/` | The Electron desktop app |
| `deployer/` | Material Radicle Deploy, the one-click deploy app |
| `docker/` | The Docker host image |
| `appliance/` | The bootable appliance image |
| `site/`, `scripts/site/` | The website |
| `.github/workflows/` | CI |

<!-- faq:start -->
## Questions and answers

The same questions as the app's Questions page, from [docs/faq.md](docs/faq.md).

<details><summary>How do I start?</summary>

Open Settings, Connection, and type the address of your Radicle HTTP service, or turn on demo data to look around.

</details>

<details><summary>Why are the buttons to comment or open issues grey?</summary>

They need a Radicle identity on the machine that runs the actions. The desktop app and the Docker host can have one. A browser pointed at a public seed can only read.

</details>

<details><summary>Why does every page say it cannot reach the node?</summary>

The app reads from a radicle-httpd service. Check the address in Settings, Connection. For a local node, start both `rad node start` and `radicle-httpd`.

</details>

<details><summary>A repository is missing. Where is it?</summary>

A node only shows what it seeds. Seed it with `rad seed <id>`, or use Seed on the repository page.

</details>

<details><summary>Who can see what I do here?</summary>

Settings, history and personal wording stay on this device. Actions such as comments are signed with your Radicle identity and travel with the repository.

</details>

<details><summary>Where is my history kept, and can I undo a change?</summary>

The History page keeps up to 2,000 lines on this device. Pick a setting change and choose Put the old value back.

</details>

<details><summary>Can the app update itself?</summary>

The desktop app installed with Setup can. It only offers published releases and installs when you choose Restart to install. The portable app and the web app cannot replace themselves.

</details>

<details><summary>Is the installer signed?</summary>

No. Windows may ask whether you trust it. The updater checks each download against the published SHA-256, which shows the file matches the release, not who made it.

</details>

<details><summary>Can I export 7z or encrypted archives?</summary>

No. The app can export many file formats and pack them in a plain ZIP. It has no 7z or encryption engine.

</details>

<details><summary>Does the app send problem reports?</summary>

Not unless you turn it on. The problem log starts off, and can only send to a private repository that you choose, from the desktop app.

</details>
<!-- faq:end -->

## Licence

MIT, with additional terms (the Dim Sum clause and one clause per protected feature) at the end of the same [LICENSE](LICENSE) file. Radicle itself is a separate project under MIT and Apache 2.0.
