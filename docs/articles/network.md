---
title: Run the node and find peers
title_yue: 開節點同搵同伴
summary: Start and stop the node, seed repositories, sync, and watch what is happening.
summary_yue: 開停節點、做種、同步，同睇住發生咩事。
category: repos
order: 3
features: rad-seed, rad-sync, rad-node-lifecycle, rad-node-connect, rad-node-routing, rad-node-inventory, rad-node-events, rad-node-sessions, rad-node-logs, seeding-policy, rad-watch
---

## What it does

Your node is the program that talks to other nodes. **Seeding** a repository means your node keeps a copy and serves it to others. The **scope** of a seed says whose changes it fetches: `followed` (delegates and people you follow) or `all`.

## How to do it

1. On the Nodes pages, start the node if it is stopped.
2. Connect to a peer with an address of the form `nodeid@host:port`.
3. Seed a repository from its page or by id, and choose a scope.
4. Use **Sync** to fetch newer refs from seeds and announce yours. Fetch only and Announce only do one half.
5. See connected peers, the routing table (who seeds what) and your inventory.
6. Read live events or the node log. Events are listened to for a few seconds at a time.
7. **Watch** waits up to 55 seconds for a branch or tag to change, or to reach a commit.

## Settings

The default policy and default scope decide what happens to repositories you made no choice about. They apply after a restart.

## What can go wrong

- **No peers.** Check the address, and that the other side accepts connections on port 8776.
- **Sync shows nothing new.** The other node may not have announced yet.
- **No log yet.** The log appears after the node has written it on that computer.

## Security

Stopping the node closes every connection. A policy of allowing everything with scope `all` fetches from anyone who publishes, so prefer `followed` on a host you care about. Blocking a node or repository by id is on the policy page.

## How it was checked

The live test connects two real nodes on a network with no internet access, seeds, syncs, watches, reads events, sessions, routing and logs, and changes policies.

## Next steps

- [Work on a patch](patches.md)
- [Your identity and the people you follow](identity.md)
