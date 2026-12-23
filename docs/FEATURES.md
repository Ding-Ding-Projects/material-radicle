# Feature checklist

Every feature of upstream Radicle (the `rad` command line tool, the node, radicle-httpd, the web explorer, the desktop app and the terminal app), plus the Git and hosting features this project adds. **App** is the state in the code on `main`; **Design** is whether the page is drawn in the design canvas. `partial` means it works only through the host bridge or misses part of the upstream behaviour. Nothing is marked done until it works.

Run `node scripts/features.mjs` for the counts.

| Id | Area | App | Design | Feature |
| --- | --- | --- | --- | --- |
| `rad-auth` | Identity | missing | done | Create or unlock an identity (rad auth) |
| `rad-self` | Identity | partial | done | Show your DID, node id, alias and key (rad self) |
| `rad-config` | Identity | missing | missing | View and edit Radicle config, alias included (rad config) |
| `rad-id` | Identity | missing | missing | Identity documents: delegates, threshold, visibility, propose and accept changes (rad id) |
| `rad-follow` | Identity | partial | done | Follow and unfollow people (rad follow, rad unfollow) |
| `rad-block` | Identity | missing | missing | Block a person or repository (rad block) |
| `rad-init` | Repositories | missing | done | Share a local Git repository on the network (rad init) |
| `rad-clone` | Repositories | partial | done | Clone an repository by id, copy the clone command (rad clone) |
| `rad-checkout` | Repositories | missing | missing | Check out a working copy of a seeded repository (rad checkout) |
| `rad-fork` | Repositories | missing | missing | Fork an repository into your namespace (rad fork) |
| `rad-ls` | Repositories | done | done | List local repositories (rad ls) |
| `rad-inspect` | Repositories | partial | missing | Inspect an repository: id, identity, refs, payload (rad inspect) |
| `rad-publish` | Repositories | missing | missing | Make a private repository public (rad publish) |
| `rad-remote` | Repositories | missing | missing | Add, remove and list peer remotes (rad remote) |
| `rad-clean` | Repositories | missing | missing | Remove remote data you no longer want (rad clean) |
| `rad-path` | Repositories | missing | missing | Show where Radicle stores data (rad path) |
| `rad-stats` | Repositories | done | done | Node and repository statistics (rad stats) |
| `rad-seed` | Network | partial | done | Seed and stop seeding an repository (rad seed, rad unseed) |
| `rad-sync` | Network | missing | done | Fetch from and announce to peers, show sync status (rad sync) |
| `rad-node-lifecycle` | Network | partial | done | Start, stop and show the node (rad node start, stop, status) |
| `rad-node-connect` | Network | partial | done | Connect to a peer by address (rad node connect) |
| `rad-node-routing` | Network | missing | missing | Routing table: which nodes seed what (rad node routing) |
| `rad-node-inventory` | Network | done | done | A node's inventory (rad node inventory, /nodes/:nid/inventory) |
| `rad-node-events` | Network | missing | missing | Live node events (rad node events) |
| `rad-node-sessions` | Network | missing | done | Connected peers and sessions (rad node sessions) |
| `rad-node-logs` | Network | missing | done | Node logs (rad node logs) |
| `seeding-policy` | Network | partial | done | Seeding policy: block or allow by default, scopes |
| `rad-watch` | Network | missing | missing | Wait for a ref to change (rad watch) |
| `issue-list` | Issues | done | done | List issues by state with search |
| `issue-show` | Issues | done | done | Show an issue with threaded discussion |
| `issue-open` | Issues | partial | done | Open an issue with title, description and labels |
| `issue-comment` | Issues | partial | done | Comment and reply |
| `issue-react` | Issues | partial | done | React to an issue or comment |
| `issue-state` | Issues | partial | done | Close and reopen |
| `issue-label` | Issues | missing | done | Add and remove labels |
| `issue-assign` | Issues | missing | done | Assign people |
| `issue-edit` | Issues | missing | missing | Edit title, description and comments |
| `issue-delete` | Issues | missing | missing | Delete an issue |
| `patch-list` | Patches | done | done | List patches by state with search |
| `patch-show` | Patches | done | done | Show revisions, reviews, merges and discussion |
| `patch-diff` | Patches | partial | done | Diff of the latest revision and between revisions |
| `patch-open` | Patches | missing | done | Open a patch from a branch (git push rad HEAD:refs/patches) |
| `patch-update` | Patches | missing | missing | Push a new revision |
| `patch-comment` | Patches | partial | done | Comment on a patch |
| `patch-review` | Patches | partial | done | Accept or reject with a summary |
| `patch-review-inline` | Patches | missing | missing | Inline review comments on diff lines |
| `patch-checkout` | Patches | partial | done | Check out a patch locally (rad patch checkout) |
| `patch-merge` | Patches | missing | done | Merge a patch |
| `patch-archive` | Patches | missing | done | Archive, mark ready or draft |
| `patch-label-assign` | Patches | missing | done | Labels and assignees on patches |
| `patch-edit-redact` | Patches | missing | missing | Edit and redact revisions |
| `rad-inbox` | Collaboration | partial | done | Inbox of notifications (rad inbox) |
| `rad-cob` | Collaboration | missing | missing | Generic collaborative objects (rad cob) |
| `node-home` | Browse | done | done | Node page: id, alias, state, addresses, policy |
| `repo-list` | Browse | done | done | Seeded and pinned repositories with search |
| `repo-header` | Browse | done | done | repository header: name, description, id, delegates, threshold, visibility, seeding count |
| `tree` | Browse | done | done | Source tree at a revision |
| `blob` | Browse | done | done | File view with line numbers, Markdown rendering, download |
| `readme` | Browse | done | done | README rendering |
| `branch-peer-switch` | Browse | missing | done | Switch branch and peer |
| `history` | Browse | done | done | Commit history |
| `commit` | Browse | done | done | Commit page with full diff |
| `peers` | Browse | done | done | Peers who pushed and their heads |
| `user-page` | Browse | missing | missing | A person's page: their repositories and activity |
| `node-lookup` | Browse | done | done | Look up any node by id |
| `activity` | Browse | missing | missing | repository activity feed |
| `git-status-stage` | Git | missing | done | Working tree status, stage and unstage files |
| `git-commit` | Git | missing | done | Commit with message, amend, signed by the Radicle key |
| `git-branches` | Git | missing | done | Create, switch, merge, rebase and delete branches |
| `git-push-pull` | Git | missing | done | Fetch, pull and push to rad |
| `git-graph` | Git | missing | done | History graph across branches |
| `git-stash` | Git | missing | done | Stash |
| `git-tags` | Git | missing | done | Tags |
| `git-cherry-revert` | Git | missing | done | Cherry-pick and revert |
| `git-blame` | Git | missing | done | Blame |
| `git-compare` | Git | missing | done | Compare any two pre-dews |
| `git-worktrees` | Git | missing | done | Worktrees |
| `git-submodules` | Git | missing | done | Submodules |
| `cheap-lfs` | Git | missing | done | Cheap LFS: pin large files as release assets, pointers in Git, verified restore |
| `docker-host` | Hosts | missing | done | Docker host with a real radicle-node, radicle-httpd and the app |
| `appliance` | Hosts | missing | done | Bootable appliance image |
| `desktop` | Hosts | partial | done | Desktop app with Squirrel installer and portable exe |
| `landing` | Hosts | missing | done | Landing page with plain look |
