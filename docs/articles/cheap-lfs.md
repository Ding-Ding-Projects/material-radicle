---
title: Keep large files out of Git
title_yue: 大檔案唔好塞入 Git
summary: Cheap LFS keeps a small pointer in Git and restores the file only when its checksum matches.
summary_yue: Cheap LFS 喺 Git 只留個指標，checksum 啱先還原。
category: code
order: 3
features: cheap-lfs
---

## What it does

Pinning a file moves its bytes into a store on the host and leaves a short text pointer in its place, in the `desktop-material/cheap-lfs/v1` format. This is not Git LFS.

## How to do it

1. In a working copy on the Git page, open the Radicle tab.
2. Enter the file's path and press **Pin as a large file**.
3. Commit the pointer.
4. To get the bytes back, press **Restore** on the file, or **Restore all**.

## Settings

The store folder is set with `CHEAP_LFS_STORE`. Files may be up to 2 GiB.

## What can go wrong

- **The object is not in the store.** The store is local to the host. Cloning the repository elsewhere copies the pointer, not the file.
- **The bytes did not match.** The restore stops and leaves the pointer as it was.

## Security

A restore is written to a temporary file and replaces the pointer only when both size and SHA-256 match. Back up the store; Git does not hold these bytes.

## How it was checked

Pin, list and restore have server tests and are driven by the live test.

## Next steps

- [Use Git in the app](git.md)
