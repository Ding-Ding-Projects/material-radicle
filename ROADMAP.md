# Roadmap

A tick means it is on `main` and passed its checks. Anything not proved for real says so.

## Sharing and recovery

- [ ] Verify node-only restart, public mirror replication, encrypted publication and single-file recovery on an updated host. Local tests are documented in [the handoff](HANDOFF.md).

## App
- [x] Radicle and Git actions, proved by the live two-node test
- [x] New Settings page and modern look
- [x] New repository from the Repositories page, one-click setup in Docker and host update, tried in the packaged Windows app
- [ ] One-click setup on a computer without Docker: covered by tests with a stand-in installer only
- [x] Who holds a copy: eating progress bar, switch-off answer, live questions and automatic retry
- [x] Who holds a copy: independent audit
- [ ] Who holds a copy: tell a node that blocks a repository apart from one that has not started
- [x] GitHub mode: every page in GitHub words and layout
- [x] GitHub mode: independent audit
- [ ] GitHub mode: Your server against a real node
- [x] Workspace: docked and split tabs, saved layouts, drawing, extensions, path drop targets, start points, settings inside search
- [ ] Workspace: opening files in an editor and dropping files, tried in the installed Windows app
- [ ] Download hand-off, publishing to other Git hosts and a rich text editor (licence needs an owner decision): not built
- [x] Personal features: colours and looks for any element, app mark, toy locks, support tickets, authenticator, schedules, focus and narrator aids
- [ ] Personal features tried in the installed Windows app
- [x] History, list exports, changelog, offline help, updates, work queue and tidy reminder, seen headless beside another docked page at 1440 and 360
- [ ] Records features tried in the installed Windows app; a real update download, the queue running real Git work and exports opened in an editor
- [x] Tools page: file converter, Base64, type maker, JSON editor, all on the device
- [x] Tools: independent audit; damaged archives refused, values no longer changed silently, files up to 200 MB
- [ ] Tools: Word, HEIC, 7z and other missing formats; pause and recovery; dropping files in the installed app
- [x] Machine tools, first part: list virtual disks, make a growing VHD, attach and detach through the Windows prompt, start, shut down and snapshot existing VMware machines, all against stand-ins
- [ ] Machine tools, second part: fixed size, bigger, converted and compacted disks, snapshot restore and delete, quick pack, new test machine and a first installer builder are written and pass tests against stand-ins; not audited
- [ ] Machine tools: tried on real disks and real VMware; host builder and the rest of the installer builder
- [x] Minecraft servers, first part: Java from the publisher on the host, checksum-checked download, run, console, settings, players, backup and restore, tested with a stand-in for Java
- [ ] Minecraft servers, second part: Java in the container image, worlds, Paper and Fabric, Modrinth add-ons and a daily schedule are written and pass tests against stand-ins; not audited
- [ ] Minecraft servers: a real server started with real Java; world generator, whitelist approval by code, other targets
- [x] Connected motion: cards open into pages, rows glide, counts roll, the commit graph draws itself, and big moments
- [ ] Motion: independent audit, a screen reader, other browsers and long lists on a slow computer
- [x] API client: requests, collections, variables, secrets, checks and runs, import and export, code, documentation, allowed addresses
- [ ] API client: scripts, mock server, live connections, OAuth 2.0, a command for build servers, comparing runs
- [ ] Local models tried with a real Ollama; starting other programs with a model: not built
- [ ] Chinese text on every page
- [ ] Open the installed Windows app on a real desktop

## Deploy app
- [x] Docker on this computer and over SSH, VMware, VirtualBox, tested with stand-in tools
- [ ] One real deployment on each target
- [x] Independent audit of the rebuilt window (with a fake Docker engine; no real deploy, VM, SSH or keyboard-only pass)

## Host
- [x] Docker image that runs Radicle 1.11, checked by the live test
- [x] Appliance on Ubuntu 26.04 that booted with a running node in its release check
- [x] Raspberry Pi image: every app file compared on the finished disk, then started in an emulator where its node answered
- [ ] Raspberry Pi image: started on a real Raspberry Pi

## Website
- [x] New pages, documentation, wiki content and link check
- [x] Independent audit (local build; the PDF pages were not inspected by eye)
- [x] Deploy app: USB, Raspberry Pi and both AWS targets, tested against stand-ins
- [ ] Deploy app: first real run of each target (a spare drive, a Raspberry Pi, an AWS account, a virtual machine)
- [x] Deploy app: a payment question that lists each AWS item with its monthly amount, seen against a stand-in account
- [ ] Cantonese for the help articles, documentation, wiki and the design board names on the website
