---
title: Share and copy repositories
title_yue: 分享同抄倉庫
summary: Put a Git repository on the network, clone one, fork it, and manage local copies.
summary_yue: 將 Git 倉庫放上網絡、clone、fork，同管理本機副本。
category: repos
order: 2
features: rad-init, rad-clone, rad-checkout, rad-fork, rad-ls, rad-inspect, rad-publish, rad-remote, rad-clean, rad-path, rad-stats
---

## What it does

A Radicle repository is a Git repository with an identity document and signed collaboration data. It is named by an id that starts with `rad:`. Every node that seeds it holds a copy.

## How to do it

- **Make a new repository.** On the Repositories page choose **New repository**, give it a name, choose public or private, and press **Create repository**. The app makes the folder, a README and a first commit, then shares it with `rad init`.
- **Set up the Windows app.** If Radicle is missing, choose **Set up now**. The app installs and starts Docker if needed, runs a host, makes your account and signs in. Windows asks for permission once. The account is saved encrypted for your Windows user; **Hosts, Copy sign-in details** shows it to you.
- **Update an older host.** If the app says the host needs an update, choose **Update now**. Your data is kept, and the old version comes back if the new one does not start.
- **Does this computer have to stay on?** A repository lives on the Radicle host that holds it. If the host runs on this computer, other computers can fetch your repositories only while this computer is on and the host is running. Nothing is lost when it is off: copies other people already have stay with them, and a repository stays reachable while any other node seeds it. A host on another computer keeps working while this one is off.
- **Share a local repository.** On the Git page, open the Radicle tab of the working copy, give a name and description, choose public or private, and press **Share with rad init**.
- **Clone by id.** On the Git page, paste the repository id, optionally a seed node, and press Clone.
- **Check out a seeded repository.** Use Check out with the id to get a working copy.
- **Fork.** Fork a repository into your own namespace from its page.
- **Make a private repository public.** Use publish.
- **Peers as remotes.** Add a person's node id as a Git remote to fetch their branches.
- **Look inside.** Inspect shows the payload, identity, refs, delegates, policy and history. The Nodes pages list local repositories and show where the data is stored.
- **Tidy up.** Clean removes remote data you no longer want. Remove local copy deletes what your node holds, after you confirm.

## Settings

Working copies are folders directly inside the host's workspace folder. Folder names may use letters, digits, dots, dashes and underscores.

## What can go wrong

- **Clone finds no seed.** Your node must reach a node that holds the repository. Connect to one, or name a seed.
- **Visibility.** Making a repository public cannot be reversed for copies others already have.

## Security

Private repositories replicate only to delegates and the peers you allow. They are not encrypted on those machines. The app refuses a working copy whose Git settings could run programs, and runs Git with repository hooks turned off.

## How it was checked

Init, clone, checkout, fork, publish, remotes, clean and inspection are driven against two real nodes by the live test. Git safety rules have their own tests.

## Next steps

- [Run the node and find peers](network.md)
- [Browse code and history](browse.md)
