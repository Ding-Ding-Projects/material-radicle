---
title: Set up a host with Material Radicle Deploy
title_yue: 用部署程式開主機
summary: A separate Windows app that creates a host and checks that it answers.
summary_yue: 另一個 Windows 程式，幫你開主機，仲會確認佢有回應。
category: run
order: 5
features: deploy-app, deploy-premade-account
---

## What it does

Material Radicle Deploy is its own app, apart from the Windows client. You choose a target, review what will be created, and get back a link that was checked. It says a deployment worked only after the node answered; otherwise it shows the failing step, the command with passwords masked, the exit code and the last lines of output.

| Target | State |
| --- | --- |
| Docker on this computer | Works |
| Docker on another machine, over your own `ssh` | Works |
| VMware or VirtualBox on this computer, running the appliance | Built; tested with stand-in tools only, never yet booted for real |
| USB stick, Raspberry Pi, AWS | Not built yet; the app says so |

## How to do it

1. Get `Material-Radicle-Deploy-*-Setup.exe` or the portable file from the [releases page](https://github.com/Ding-Ding-Projects/material-radicle/releases).
2. Install and start Docker on the target, or install VMware or VirtualBox for a virtual machine.
3. Choose the target, fill in the options and review the plan.
4. Deploy, then open the link and create the owner account straight away.

To have the account ready, tick **Pre make the host account** and give a name and a password of at least 10 characters. The app does not save the password.

On Windows with Docker Desktop, the repository's `host.bat` is a smaller way to do the same: it starts the published image with `docker/docker-compose.yml`, waits until the node answers and prints the link. `host.bat --detached` returns after the check and `host.bat --logs` follows the logs.

## What can go wrong

- **Docker is not running.** Start Docker Desktop, wait for the engine, then check again.
- **The link works here and not on another device.** A checked address means this computer reached it; a firewall can still block others.
- **A run fails or is cancelled.** The app lists what was left behind.

## Security

Nothing is made reachable from the public internet without an explicit choice. The first account created on a new host owns it. Data is deleted only when you ask for that separately, and the app manages only the instances it created. The files are not code signed.

## How it was checked

The app's tests use stand-in tools, and the pre-made account option was tried on a real host start. It has not yet made a real deployment and has not been opened on a real Windows PC.

## Next steps

- [Run your own Docker host](docker-host.md)
- [Sign in and protect the host](sign-in.md)
