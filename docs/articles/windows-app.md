---
title: Use the Windows app
title_yue: 用 Windows 程式
summary: An installer or a portable file that works with this computer or with a host.
summary_yue: 安裝版或者免安裝版，可以用呢部機或者連去主機。
category: run
order: 4
features: desktop
---

## What it does

The Windows app holds the same pages as the web app. On its own computer it can run Git, `rad` and Docker when they are installed. Radicle publishes no Windows node, so for node features you point the app at a host.

It has not yet been installed and opened on a real Windows PC, so treat it as early. The files are not code signed, and Windows may warn about an unknown publisher.

## How to do it

1. Download `Material-Radicle-0.1.1-Setup.exe` or the portable file from the [download page](../download.html), and compare the SHA-256 value.
2. Start it. If Radicle is missing, **Set up now** installs and starts Docker when needed, runs a host, makes your account and signs in. Windows asks for permission once if Docker has to be installed.
3. Open **Hosts**. Choose **Use this computer**, or add the address of a host, or start a host in Docker on this computer.
4. For a remote host, sign in. The password is typed in a window owned by the app.

Starting a host here downloads the published image and creates a container named `material-radicle-desktop` with a volume for its data. It is reachable only from this computer unless you choose to share it on the network.

## Settings

The port of the local host must be from 1024 to 65535. Stopping or removing the container keeps the data. Deleting the data is a separate action that asks first and cannot be undone.

## What can go wrong

- **"Docker is not installed" or "not answering".** Install Docker Desktop, start it, then check again.
- **The host did not become healthy.** It is left running so you can read its log.
- **A feature says it needs a Radicle identity.** This computer has no `rad`. Use a host.

## Security

Saved hosts and their sessions stay in the app's main process. The pages never receive a session cookie or a token. An `http` address to another machine shows a warning, because the password would cross the network unprotected.

## How it was checked

CI builds the installer and the portable file on Windows and runs the desktop tests. Installing and opening them on a real PC has not been done yet.

## Next steps

- [Run your own Docker host](docker-host.md)
- [Sign in and protect the host](sign-in.md)
