---
title: Your identity and the people you follow
title_yue: 你嘅身分同你追蹤嘅人
summary: Make a key, share your DID, follow or block people, and change who controls a repository.
summary_yue: 開條鑰匙、分享 DID、追蹤或封鎖人，同改邊個話事。
category: repos
order: 1
features: rad-auth, rad-self, rad-config, rad-id, rad-follow, rad-block
---

## What it does

In Radicle you are a key pair, not an account on a server. Your **DID** names you as a person and your **node id** is the same key as peers see it. The **Identity** page shows both, the public key and where the files are kept.

## How to do it

- **Create an identity.** On a computer that has none, enter an alias (up to 32 letters, digits, dots, dashes or underscores) and a passphrase, then create it.
- **Change the configuration.** The Nodes pages show the Radicle configuration, let you change known settings, and set other keys with a JSON value.
- **Follow or block.** On a person's page or the policy lists, choose Follow or Block. Following lets your node fetch what that person publishes in repositories seeded with the followed scope.
- **Change a repository's identity document.** Propose a revision that adds or removes delegates, changes the threshold or visibility, or the project name, description or default branch. Delegates then accept or reject it. It takes effect when enough of them accept.

## Settings

Changes to the configuration apply after the node restarts. The threshold is the number of delegates who must agree.

## What can go wrong

- **"This computer already has a Radicle identity."** The app never overwrites a key.
- **Lost passphrase or keys folder.** It cannot be recovered. Back up the keys folder.
- **An alias is not proof.** Anyone can choose the same alias. Compare the DID or the key fingerprint.

## Security

The passphrase is passed to `rad` on standard input, never as a command argument. The private key stays on the machine that runs the node. Removing delegates and making a repository public ask for confirmation, because copies that others fetched cannot be taken back.

## How it was checked

The live node test creates an identity on a fresh home the way the app does, then drives follow, block, identity revision and configuration actions against real nodes.

## Next steps

- [Share and copy repositories](repositories.md)
- [Run the node and find peers](network.md)
