---
title: Start the appliance image
title_yue: 用開機映像
summary: A disk image that boots straight into the node and the app.
summary_yue: 一開機就行節點同 app 嘅磁碟映像。
category: run
order: 3
features: appliance
---

## What it does

The appliance is an Ubuntu 26.04 system with the Radicle node, `radicle-httpd` and Material Radicle installed as one service that starts on boot. It comes as `material-radicle-appliance.qcow2` for virtual machines and `material-radicle-appliance.img.zst` for a USB stick or disk.

## How to do it

1. Get the files from the [download page](../download.html) and compare each one with its SHA-256 value.
2. If a file was published in numbered parts, join them in order into one file first.
3. For a virtual machine, attach the qcow2 disk and give the machine a network adapter.
4. For a USB stick, unpack the `.img.zst` with `zstd -d` and write the raw image with a disk imaging tool. Writing erases everything on the stick.
5. Boot it. The console shows the address, such as `http://192.168.1.20:8080`.
6. Open that address and create the owner account straight away.

## Settings

The appliance takes its network address by DHCP. The node listens for peers on port 8776 and the app on port 8080. Data lives in `/var/lib/radicle`. No login password is set for the console; give the machine a cloud-init NoCloud seed if you need a shell.

## What can go wrong

- **No address on the console.** Check that the network adapter is connected and that the network hands out addresses.
- **The page is not there yet.** The first start creates an identity and can take about a minute.
- **The disk is full.** The image is 12 GB. Enlarge the virtual disk if you seed many repositories.

## Security

The appliance serves plain HTTP on your network. Create the owner account before anyone else can reach it, and do not forward port 8080 to the internet. See [Sign in and protect the host](sign-in.md).

## How it was checked

CI checks the base image against its published checksum, builds the disk, boots the qcow2 under KVM and waits until the real node answers through the app. The raw image for USB sticks has not been booted on physical hardware.

## Next steps

- [Sign in and protect the host](sign-in.md)
- [Run the node and find peers](network.md)
