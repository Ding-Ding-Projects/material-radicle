# Feature checklist

Every feature of upstream Radicle (the `rad` command line tool, the node, radicle-httpd, the web explorer, the desktop app and the terminal app), plus the Git and hosting features this project adds. **App** is the state in the code on `main`; **Design** is whether the page is drawn in the design canvas. `partial` means it works only through the host bridge or misses part of the upstream behaviour. Nothing is marked done until it works.

A network or Git action is marked done once it passes the live node test (`.github/workflows/live-test.yml`): two real Radicle nodes on an isolated network with no internet, driven through the same endpoints the app uses, with throwaway repositories.

Run `node scripts/features.mjs` for the counts.

| Id | Area | App | Design | Feature |
| --- | --- | --- | --- | --- |
| `rad-auth` | Identity | done | done | Create or unlock an identity (rad auth) |
| `rad-self` | Identity | done | done | Show your DID, node id, alias and key (rad self) |
| `rad-config` | Identity | done | done | View and edit Radicle config, alias included (rad config) |
| `rad-id` | Identity | done | done | Identity documents: delegates, threshold, visibility, propose and accept changes (rad id) |
| `rad-follow` | Identity | done | done | Follow and unfollow people (rad follow, rad unfollow) |
| `rad-block` | Identity | done | done | Block a person or repository (rad block) |
| `rad-init` | Repositories | done | done | Share a local Git repository on the network (rad init) |
| `rad-clone` | Repositories | done | done | Clone an repository by id, copy the clone command (rad clone) |
| `rad-checkout` | Repositories | done | done | Check out a working copy of a seeded repository (rad checkout) |
| `rad-fork` | Repositories | done | done | Fork an repository into your namespace (rad fork) |
| `rad-ls` | Repositories | done | done | List local repositories (rad ls) |
| `rad-inspect` | Repositories | done | done | Inspect an repository: id, identity, refs, payload (rad inspect) |
| `rad-publish` | Repositories | done | done | Make a private repository public (rad publish) |
| `rad-remote` | Repositories | done | done | Add, remove and list peer remotes (rad remote) |
| `rad-clean` | Repositories | done | done | Remove remote data you no longer want (rad clean) |
| `rad-path` | Repositories | done | done | Show where Radicle stores data (rad path) |
| `rad-stats` | Repositories | done | done | Node and repository statistics (rad stats) |
| `rad-seed` | Network | done | done | Seed and stop seeding an repository (rad seed, rad unseed) |
| `rad-sync` | Network | done | done | Fetch from and announce to peers, show sync status (rad sync) |
| `rad-node-lifecycle` | Network | done | done | Start, stop and show the node (rad node start, stop, status) |
| `rad-node-connect` | Network | done | done | Connect to a peer by address (rad node connect) |
| `rad-node-routing` | Network | done | done | Routing table: which nodes seed what (rad node routing) |
| `rad-node-inventory` | Network | done | done | A node's inventory (rad node inventory, /nodes/:nid/inventory) |
| `rad-node-events` | Network | done | done | Live node events (rad node events) |
| `rad-node-sessions` | Network | done | done | Connected peers and sessions (rad node sessions) |
| `rad-node-logs` | Network | done | done | Node logs (rad node logs) |
| `seeding-policy` | Network | done | done | Seeding policy: block or allow by default, scopes |
| `rad-watch` | Network | done | done | Wait for a ref to change (rad watch) |
| `issue-list` | Issues | done | done | List issues by state with search |
| `issue-show` | Issues | done | done | Show an issue with threaded discussion |
| `issue-open` | Issues | done | done | Open an issue with title, description and labels |
| `issue-comment` | Issues | done | done | Comment and reply |
| `issue-react` | Issues | done | done | React to an issue or comment |
| `issue-state` | Issues | done | done | Close and reopen |
| `issue-label` | Issues | done | done | Add and remove labels |
| `issue-assign` | Issues | done | done | Assign people |
| `issue-edit` | Issues | done | done | Edit title, description and comments |
| `issue-delete` | Issues | done | done | Delete an issue |
| `patch-list` | Patches | done | done | List patches by state with search |
| `patch-show` | Patches | done | done | Show revisions, reviews, merges and discussion |
| `patch-diff` | Patches | done | done | Diff of the latest revision and between revisions |
| `patch-open` | Patches | done | done | Open a patch from a branch (git push rad HEAD:refs/patches) |
| `patch-update` | Patches | done | done | Push a new revision |
| `patch-comment` | Patches | done | done | Comment on a patch |
| `patch-review` | Patches | done | done | Accept or reject with a summary |
| `patch-review-inline` | Patches | partial | done | Inline review comments on diff lines (shown on the diff; rad 1.10.3 has no command to add one, so adding waits on upstream) |
| `patch-checkout` | Patches | done | done | Check out a patch locally (rad patch checkout) |
| `patch-merge` | Patches | done | done | Merge a patch |
| `patch-archive` | Patches | done | done | Archive, mark ready or draft |
| `patch-label-assign` | Patches | done | done | Labels and assignees on patches |
| `patch-edit-redact` | Patches | done | done | Edit and redact revisions |
| `rad-inbox` | Collaboration | done | done | Inbox of notifications (rad inbox) |
| `rad-cob` | Collaboration | done | done | Generic collaborative objects (rad cob) |
| `node-home` | Browse | done | done | Node page: id, alias, state, addresses, policy |
| `repo-list` | Browse | done | done | Seeded and pinned repositories with search |
| `repo-header` | Browse | done | done | repository header: name, description, id, delegates, threshold, visibility, seeding count |
| `tree` | Browse | done | done | Source tree at a revision |
| `blob` | Browse | done | done | File view with line numbers, Markdown rendering, download |
| `readme` | Browse | done | done | README rendering |
| `branch-peer-switch` | Browse | done | done | Switch branch and peer |
| `history` | Browse | done | done | Commit history |
| `commit` | Browse | done | done | Commit page with full diff |
| `peers` | Browse | done | done | Peers who pushed and their heads |
| `user-page` | Browse | done | done | A person's page: their repositories and activity |
| `node-lookup` | Browse | done | done | Look up any node by id |
| `activity` | Browse | done | done | repository activity feed |
| `git-status-stage` | Git | done | done | Working tree status, stage and unstage files |
| `git-commit` | Git | done | done | Commit with message and amend |
| `git-branches` | Git | done | done | Create, switch, merge, rebase and delete branches |
| `git-push-pull` | Git | done | done | Fetch, pull and push to rad |
| `git-graph` | Git | done | done | History graph across branches |
| `git-stash` | Git | done | done | Stash |
| `git-tags` | Git | done | done | Tags |
| `git-cherry-revert` | Git | done | done | Cherry-pick and revert |
| `git-blame` | Git | done | done | Blame |
| `git-compare` | Git | done | done | Compare any two commits |
| `git-worktrees` | Git | done | done | Worktrees |
| `git-submodules` | Git | done | done | Submodules |
| `api-client` | Tools | done | done | API client: collections, environments, secrets, sign in, checks and runs, Postman import and export, code, documentation, history, allowed addresses; request scripts before sending and after the answer (Postman pm: variables, response, test, expect) in a worker with no network and a 2 second limit; mocks that answer from saved examples; live WebSocket and server-event connections with a message log, on the allowed list |
| `local-models` | Tools | done | done | Ollama models: state, download, chat and remove. Checked in CI against a real Ollama with a tiny model (real-tests: download, listed, a chat answer, unload, remove) |
| `cheap-lfs` | Git | done | done | Cheap LFS: pin large files as release assets, pointers in Git, verified restore |
| `github-sync-list` | GitHub sync | partial | done | Sync from GitHub: list every repository of the added GitHub accounts and organisations (REST API, every page) with description, language, size, stars, visibility, fork, archived and template marks, topics, last push and sync state; search, organisation filter and bulk selection. Unit tested with a fake GitHub API; not yet tried with a real GitHub token |
| `github-sync-rules` | GitHub sync | done | done | Advanced selection: ordered include and leave-out rules (account, name or regex, topic, language, size, visibility, fork, archived, template, last push) with a live count |
| `github-sync-queue` | GitHub sync | partial | done | Sync queue kept on disk (each step written and flushed before it starts, atomic rename); after a kill it resumes at the cut-off step, sends only the refs Radicle lacks and shows that it picked up where it stopped. Kill-and-resume is unit tested with fakes; the live node test syncs a stand-in GitHub served on the host |
| `github-sync-private` | GitHub sync | partial | done | Private GitHub repositories become private Radicle repositories (rad init --private, allow list), never announced, with a yes asked for each new one; checked in the live node test with a stand-in GitHub |
| `github-sync-big` | GitHub sync | partial | done | Repositories over the 500 MiB fetch limit are fetched, then their history is split into part repositories plus a master repository (publishGitSplit), resumed from the queue after a crash; private ones make private parts. Unit tested with a stand-in; not yet run with a real repository over 500 MiB |
| `github-sync-releases` | GitHub sync | partial | done | GitHub release files go into an encrypted storage disk of your choice (github-releases/<repository>/<tag>/<file>), files already there are not sent again, and the token never goes to the file storage GitHub redirects to. Unit tested; a real run needs a GitHub token |
| `split-master` | Storage | done | done | Split data over one Radicle fetch (limits.fetchPackReceive, 500 MiB by default; 480 MiB parts) into part repositories plus one master repository with a manifest; joining checks every part before writing. The live node test (weekly and by hand) uploads 1100 MiB with the default part size, splits it over the real limit and joins it on a second real node with the same SHA-256 |
| `split-git-history` | Storage | done | done | A working copy whose history is over the fetch limit is cut into Git bundles under the part size, published as part repositories and a master, and joined on another node into a working copy with the branch checked out. The live node test does it with 690 MiB of history that does not compress and checks the same newest commit on the second real node |
| `encrypted-container` | Storage | done | done | The encrypted container format of Material File Encryptor (AES-256-GCM in 1 MiB chunks, PBKDF2-SHA256 600000 rounds, final-chunk flag in the AAD). Checked both ways against Material File Encryptor's own code in CI (real-tests: files it encrypts open here, files made here open there, a wrong password is refused) |
| `storage-disk` | Storage | partial | done | Encrypted storage disk: name, size, private (rad init --private, allow list, never announced) or public, a password typed twice with a strength meter; files encrypted on arrival, listed, downloaded and removed; lock, lock when idle; sync by itself when idle, part by part from a journal, sending only changed parts; the master's manifest is encrypted. It is an encrypted folder store: not mounted as a drive letter. The desktop app runs the same code but has not been tried on Windows |
| `storage-disk-fetch` | Storage | partial | done | Open a disk on another computer from its master repository and the password: every part is checked, the copy is read only |
| `host-upload-split` | Hosts | done | done | Big uploads on the Docker host: sent in pieces that continue after an interruption, split in the background into part repositories and a master, shared with the network, progress on the page, resumed from the journal after a restart. The live node test sends 1100 MiB in pieces through a real host and the second node joins it with the same SHA-256 |
| `docker-host` | Hosts | done | done | Docker host with a real radicle-node, radicle-httpd and the app |
| `appliance` | Hosts | done | done | Bootable appliance image |
| `desktop` | Hosts | done | done | Desktop app with Squirrel installer and portable exe, built and released by CI. CI installs both released Setup.exe files on a Windows runner, starts the installed apps and both portable files and checks they keep running (real-tests) |
| `landing` | Hosts | done | done | Landing page with plain look |
| `deploy-app` | Hosts | partial | done | Separate deploy app with installer and portable exe. Docker on this computer and over ssh pass real tests in CI (real-tests: the published host deployed, health, update, stop, start, restart, remove). VMware, VirtualBox, USB, Raspberry Pi and both AWS targets are tested with stand-in tools only: they need real hardware, a desktop hypervisor or a paid account |
| `deploy-premade-account` | Hosts | done | done | Deploy app option to pre make the host sign-in account; tested on a real host start with the option on and off |
| `codex-meter` | Tools | done | done | Codex reset meter in the app, the deploy app and on the website: the last global reset, a community estimate and the person's own two windows, with coloured updates |
| `curious` | Tools | done | done | "For the curious" files below the progress of each job: JSON and CSV, and for image work a Dockerfile and a Compose record that run nothing |
| `site-personal` | Hosts | done | done | The website and the deploy app have the app's search, right-click menu, accessibility tools, colours, locks, narrator, schedules, tour, questions and changelog |
| `deploy-tabs` | Hosts | done | done | Deploy app: tabs for every page and opened instance (close, pin, move, reopen, menu, keyboard), several instances at once, a dropped file or folder fills a path box, and a two-second hold after the typed name before data is deleted |
| `design-downloads` | Hosts | done | done | Every design board can be downloaded from the website, one by one as a file that works with no network, or all together |
