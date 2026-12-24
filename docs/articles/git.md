---
title: Use Git in the app
title_yue: 喺 app 入面用 Git
summary: Stage, commit, branch, merge, rebase, stash, recover and push from a real checkout.
summary_yue: 喺真 checkout 暫存、commit、開 branch、merge、rebase、stash、救返同推送。
category: code
order: 2
features: git-status-stage, git-commit, git-branches, git-push-pull, git-graph, git-stash, git-tags, git-cherry-revert, git-blame, git-compare, git-worktrees, git-submodules
---

## What it does

The **Git** page works on real working copies in the workspace of a host or of this computer. It runs real Git, so it works even where `rad` is missing.

## How to do it

- **Changes.** Stage or unstage files, single parts or single lines, then commit. You can amend the last commit.
- **History.** See the graph across branches, search messages, and from a commit make a branch or tag, cherry-pick, revert, check out or reset.
- **Branches.** Create, switch, merge, rebase, rename, delete and set what a branch tracks. Manage tags and remotes.
- **Stash and folders.** Stash and bring back changes, add and remove worktrees, update submodules.
- **Blame and compare.** Who wrote each line, the history of a file, and the difference between any two commits.
- **Recover and clean.** The list of every move of the working copy helps you find a lost commit. Cleaning shows a preview and deletes nothing until you choose and confirm.
- **Send.** Fetch, pull, pull and rebase, or push to Radicle.
- **Conflicts.** Choose a side, keep both, or edit the result, then continue, skip or abort.

## Settings

The workspace folder is set on the host with `WORKSPACE_DIR`.

## What can go wrong

- **A push is refused.** The app will not push to a folder inside the workspace, because that folder's hooks would run.
- **Deleting a branch or resetting** can lose commits. The app asks first, and the Recover list usually still has them.
- **A folder is missing from the list.** It must be a Git working copy directly inside the workspace.

## Security

Every value is checked and passed as a separate argument, never through a shell. Repository hooks and other settings that would run programs are turned off.

## How it was checked

Server tests run these actions against real Git, including tests written to break them, and the live test drives them on a host.

## Next steps

- [Keep large files out of Git](cheap-lfs.md)
- [Work with patches](patches.md)
