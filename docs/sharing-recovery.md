# Sharing and recovery

## Check whether anyone else has a copy

Open the working copy and select Radicle. A repository ID means the project exists locally. Initializing an existing project does not change its visibility. Push sends commits to the configured destination. Use Network to check which other computers have confirmed the newest version. The public catalogue can omit private projects.

On Home, select **Sync now** to see progress and the result. Public projects try Iris and Rosa even if another peer is already connected. An announcement, a connected peer and a confirmed copy are three different results. Keep a separate backup. Private projects need a trusted recipient with access. Automatic public mirror retries are unavailable for them. Read the [Radicle safety notice](https://radicle.dev/faq) before sharing sensitive work.

## Change seeding

New identities created by the app start with Allow for public projects. This can consume considerable bandwidth and storage. Existing identities keep their saved choice. Under **Nodes → Policies**, save the default or scope, then choose **Restart now** or **Later**. The node temporarily disconnects. To restart later use **Node and peers → Restart Radicle**. This changes what this computer accepts. It does not grant any other computer access to private data.

## Publish encrypted files

On a local or HTTPS connection, choose **Public with encrypted files** from New repository or the Radicle sharing card. Enter a local name and a strong password twice. Create the copy, then review the files in Encrypted storage. New empty copies take files there. For a working copy, only regular files from the latest commit are imported once. Commit changes first. Symbolic links and submodules are unsupported. Future changes to the source folder are not mirrored.

The host encrypts the files and manifest using the encrypted storage format. The public project has a generated name. Others can retain ciphertext and see transfer sizes. Protect the password and save the master ID separately after synchronization. To fetch it on another computer use Encrypted storage with the master ID and password. Creating an encrypted copy does not protect a previous public version. Publishing the original is a separate irreversible choice.

## Reinstall and recover

If the host lives on another computer, reconnect and sign in after reinstalling the client. Before replacing a host, finish transfers and use a trusted local or HTTPS connection. Open **Backup and restore**, enter and confirm a backup password, then choose **Export full recovery file**. It includes the signing identity, stored repositories, workspace, encrypted disks and host sign-in data. Keep the downloaded .mrbackup off the host. Keep the password separate. The backup is sensitive. It cannot include work stored only on another computer. Verify it with **Check the backup** before erasing anything.

On the replacement host choose the file, enter its password and press **Restore all**. A different key needs confirmation. A partial backup requires review. The service checks every chunk before applying changes and retains previous data. A staged restore takes effect at service startup. Sign back in, compare the node ID and latest commits, and open representative files. Do not run the same identity on two hosts. Keep the old backup until verified.
