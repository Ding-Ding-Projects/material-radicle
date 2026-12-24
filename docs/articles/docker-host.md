---
title: Run your own Docker host
title_yue: 自己開 Docker 主機
summary: One container with a real Radicle node, its HTTP service and the app.
summary_yue: 一個 container 入面有真 Radicle 節點、HTTP 服務同個 app。
category: run
order: 1
features: docker-host
---

## What it does

The image `ghcr.io/ding-ding-projects/material-radicle:latest` starts three things together: a Radicle node, `radicle-httpd` (which answers read requests) and the Material Radicle server, which serves the app and runs a fixed list of `rad` and Git actions. If any of the three stops, the container exits so that Docker can restart it.

## How to do it

1. Install Docker and start it.
2. Run the host, open to this computer only:

   ```
   docker run -d --name material-radicle -p 127.0.0.1:8080:8080 -p 8776:8776 -v radicle-home:/radicle ghcr.io/ding-ding-projects/material-radicle:latest
   ```

3. Open `http://localhost:8080`.
4. Open the Account page and create the owner account straight away. The first account that registers becomes the owner.
5. Look at the Identity page. The first start created a Radicle identity for the node.

On Windows, `host.bat` in the repository starts the host from the Compose file and prints the link. The separate [deploy app](deploy.md) does it with a few clicks.

The repository also has `docker/docker-compose.yml`, which publishes ports 8080 and 8776, and 25565 to 25569 for game servers, on every network interface and keeps data in a volume called `radicle-home`.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `RAD_ALIAS` | `material-radicle` | The name of the identity made on first start. |
| `RAD_PASSPHRASE` | empty | The passphrase of that identity. |
| `RAD_NODE_PORT` | `8776` | Where the node listens for peers. |
| `PORT` | `8080` | Where the app answers. |
| `BRIDGE` | on | Set to `off` to turn every action off and only read. |
| `ALLOWED_ORIGINS` | empty | Other web addresses that may talk to this host. |

Port 8776 lets other Radicle nodes dial yours. Leave it unpublished to keep the node private.

## Game servers

The image includes a headless Java 25 runtime, so the Minecraft servers page can start a server. A game server listens on its own port, 25565 unless you choose another one. Players can reach it only when that port is published:

- With Compose, ports 25565 to 25569 are already published. Set `MINECRAFT_PORTS` to another range of five ports if these are taken, for example `25665-25669`. Servers inside the container still use 25565 to 25569.
- With `docker run`, add `-p 25565:25565`.

Versions of Minecraft that were made for Java 8 may not run on Java 25. On a host without Docker, install Java yourself or set `MINECRAFT_JAVA` to its path.

## What can go wrong

- **The page does not load at once.** The node needs a little while on first start. `docker logs material-radicle` shows the progress.
- **The port is taken.** Publish another one, for example `-p 127.0.0.1:8090:8080`.
- **You removed the container.** The identity and repositories stay in the volume. Removing the volume deletes the key, and a lost key cannot be recovered.

## Security

- Before you publish port 8080 on a network, create the owner account. Until then, whoever reaches the address first can claim it.
- Reading repositories, issues and patches is public by default. The owner can turn on "Require sign-in to read" on the Account page. Peers still replicate over Radicle as before.
- The app speaks plain HTTP. Use it on a network you trust, or put an HTTPS proxy in front.
- Passwords need at least 10 characters and are stored as scrypt hashes. Sessions live in memory, so a restart signs everyone out.

## How it was checked

On every push to the main branch, CI builds the image, starts it, and waits until the real node answers through the app before publishing it. A second workflow starts two hosts on a network with no internet access and drives the app actions between them.

## Next steps

- [Sign in and protect the host](sign-in.md)
- [Run the node and find peers](network.md)
- [Start the appliance instead](appliance.md)
