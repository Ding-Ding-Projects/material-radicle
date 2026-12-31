# The Android and iOS apps

The phone apps in `mobile/` show the same app as the web page and the desktop apps (`ui/src`), with a
small native part for what a page cannot do: files in the app's own folder, the phone's key store,
requests to a host, and saving a file where you choose.

## Why a phone needs a host

A Radicle node does not run on a phone, so the app talks to a Material Radicle host you run.

- `radicle-node` 0.23 stops at once when the `git` program (2.47 or newer) is missing, and it starts
  `git` and `ssh` programs while it works. iOS does not let an app start other programs. Android has
  neither program.
- Tried on an Android emulator: `rad` and `radicle-node` compile for Android, and both stop with
  "A Git installation is required for Radicle to run."
- Tried for iOS: `radicle-node` 0.23 does not compile, because it needs semaphore functions iOS lacks.

Without a host the app can still look around public Radicle servers, use Storage, and use the tools
that work on the device.

## What is on a phone

| Feature | Where the work is done |
| --- | --- |
| Hosts: add by address or by scanning a code, test, edit, sign in, switch, remove | the phone and your host |
| Repositories, source, commits, branches, tags, diffs | your host, or a public server |
| Issues, patches, reviews, comments, reactions, inbox | your host |
| New repository, clone, commit, branches, push, share, seed, who has a copy | your host |
| Add files to a working copy (up to the size your host takes) | sent from the phone to your host |
| Sync from GitHub, Radicle CI, node, peers, identity, accounts | your host |
| Encrypted disks on the host, big files, backup and restore of the host | your host |
| Extensions, Minecraft servers, local models, API client | your host |
| Look around public servers, open Radicle links | the phone |
| **Storage**: personal files, encrypted (phone apps only) | the phone |
| File converter, Base64, make types, JSON editor, drawing | the phone |
| Authenticator, locks, support tickets, notifications, history, changelog | the phone |
| Languages, wording, appearance, plain look, motion, accessibility, schedules, School mode, tour, usage reset meter | the phone |
| Updates: tells you about a newer version | the phone |

## What is left out, because it needs a computer

| Left out | What it needs |
| --- | --- |
| Live folder and its drive letter in File Explorer | Windows |
| Open a working copy in File Explorer | Windows |
| Machine tools: virtual disks, test virtual machines | Windows and VMware |
| Installer builder and quick packs (`.exe`, setup) | Windows |
| Set up a Radicle host on this machine, start and stop it | Docker |
| Open the Deploy app | a desktop |
| "This computer" as the place where actions run | Git and Radicle on the machine |
| Open files in a code editor, read the path of a dropped file | programs on a computer |
| Choose the data folder | a file system the app may use freely |
| Scheduled backups to a local folder | an app that keeps running |
| Problem log sent through the GitHub command-line tool | that tool |
| Installing its own updates, portable version | Windows |
| Window buttons, the guide for reinstalling Windows | Windows |

The Windows and Linux apps keep all of these.

## Storage

- One password, typed once. The key then stays in the phone's key store (Keychain, Android Keystore)
  until you press Lock. A lock by face or fingerprint can be added; it is off at first.
- Encryption is libsodium: Argon2id for the password, XChaCha20-Poly1305 for names and keys, and its
  secretstream for contents. File names, folders and the small pictures in the list are encrypted too.
  The number of files, their sizes and their dates on the disk are not hidden.
- Nothing in Storage is sent to Radicle, to a host or to anybody else.
- **A forgotten password cannot be recovered.**
- **Deleting the app deletes its files.** Make a backup copy: one encrypted file, saved where you
  choose, that opens with the password of the day it was made.
- The original of a file you add stays where it was, not encrypted.
- An open file is decrypted into the memory of the web view, which may keep parts of large ones in its
  own private cache while the file is open.

## Putting it on an Android phone

Open `Material-Radicle-android.apk` from the release `phone-latest` on the phone, allow the install,
and open the app.

From 0.1.26 on, every version has the same signing key, so a new one installs over the old one and the
files in Storage stay. Versions 0.1.21 and older had a test key: make a backup copy in Storage, remove
the app, install the new one, and bring the backup copy back.

## Putting it on an iPhone or iPad without a Mac

A Windows PC is enough. The app is signed with your own Apple Account, on your own PC.

1. On the PC, install iTunes and AltServer (from altstore.io) and connect the iPhone with its cable.
2. Choose AltServer in the Windows tray, then Install AltStore, then your iPhone.
3. On the iPhone, trust your Apple Account under Settings, General, VPN and Device Management, and turn
   on Developer Mode under Settings, Privacy and Security.
4. In AltStore, open Sources, add the address below, and install Material Radicle from it.

```
https://github.com/Ding-Ding-Projects/material-radicle/releases/download/phone-latest/altstore.json
```

With a free Apple Account, Apple lets an app installed this way run for 7 days. AltStore renews it when
the iPhone and the PC are on the same Wi-Fi and AltServer is open. The files in Storage stay.
With the paid Apple Developer Program the app can come through TestFlight instead.

## Building

    npm ci
    npm ci --prefix mobile
    npm run web --prefix mobile
    npx --prefix mobile cap sync

`mobile/android` then builds with Gradle and `mobile/ios/App` with Xcode. CI does all of this in
`.github/workflows/phone-release.yml`.
