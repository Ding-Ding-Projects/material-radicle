---
title: Browse code and history
title_yue: 睇程式碼同歷史
summary: Source trees, files, commits, peers and people, readable without signing in.
summary_yue: 檔案樹、檔案、commit、同伴同人，唔使登入都睇到。
category: code
order: 1
features: node-home, repo-list, repo-header, tree, blob, readme, branch-peer-switch, history, commit, peers, user-page, node-lookup, activity
---

## What it does

The read pages get their data from `radicle-httpd`: your own, a public seed's, or the one in the Docker host. The hosted copy of the app uses sample data instead and says so on every page.

## How to do it

- Open **Repositories** and search the list.
- On a repository, switch between Source, Commits, Issues, Patches, Peers, Activity, Network and Git.
- In Source, choose a branch or a peer, open files, read the README, copy a link or download a file.
- Open a commit to see its full diff.
- Open a person's page for their repositories, or look any node up by its id.

## Settings

Set the address of the HTTP service under Settings, Connect to a node, and test it there. Turn demo data on or off in the same place.

## What can go wrong

- **"radicle-httpd did not answer."** Check the address and that the service runs.
- **401.** The owner requires sign-in to read.
- **A binary file is not shown.** Clone the repository to open it.

## Security

Markdown from repositories is shown as formatted text. The host's read API accepts only read requests.

## How it was checked

Interface tests cover the repository pages against sample data, and CI waits for a real node to answer through the app.

## Next steps

- [Use Git in the app](git.md)
- [Share and copy repositories](repositories.md)
