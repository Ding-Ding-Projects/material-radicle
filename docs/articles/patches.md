---
title: Work with patches
title_yue: 搞補丁
summary: Open a patch from a branch, add revisions, review the diff and merge.
summary_yue: 由 branch 開補丁、加修訂、睇 diff 同合併。
category: work
order: 1
features: patch-list, patch-show, patch-diff, patch-open, patch-update, patch-comment, patch-review, patch-review-inline, patch-checkout, patch-merge, patch-archive, patch-label-assign, patch-edit-redact
---

## What it does

A patch is a proposed change stored inside the repository. It has revisions, comments and reviews, and it travels to every peer that seeds the repository. The [guide](../guide.html) walks through one trip from author to reviewer and back.

## How to do it

**Open a patch**

1. In a working copy on the Git page, create a branch and commit your work.
2. Press **Open a patch**. This pushes the branch to Radicle as a new patch.
3. To add a revision later, commit more and press **Update patch**. It stops if someone else pushed to that branch.

**Review a patch**

1. Open the repository and choose **Patches**. Filter by state, label or assignee.
2. Read the Conversation, then **Changes**. You can compare any two revisions.
3. Comment, or select a line number to quote that line in a comment.
4. Choose the revision to review, write a summary, and press **Accept** or **Reject**.

**Merge a patch**

1. Check the repository out on the Git page, with no uncommitted changes.
2. Open the **Merge** section of the patch and press **Merge and push**. The app fetches, switches to the default branch, merges the revision and pushes. If the merge conflicts or the push fails, the working copy is put back as it was.

You can also check a patch out to try it, mark it draft or ready, archive it, edit its title and description, add labels and assignees, redact a revision or delete the patch.

## Settings

Patch lists keep their filters while you use them. Review drafts are kept until you send them.

## What can go wrong

- **New inline comments.** Review comments made on lines elsewhere are shown in the diff, but this version of `rad` has no command to add one. Use a comment that quotes the line.
- **"The working copy has uncommitted changes."** Commit or stash them, then merge again.
- **A file is in the way.** If the patch adds a file where you have an untracked one, the merge refuses so your file is not replaced.

## Security

Read a diff before you check a patch out or run it. Deleting and redacting act on your node; peers that already fetched the data may keep it.

## How it was checked

The live test opens, comments, reacts, reviews, labels, assigns, edits, redacts, archives, checks out and merges patches across two real nodes. Merge safety has its own tests in `server/test/merge.test.mjs`.

## Next steps

- [Track issues](issues.md)
- [Use Git in the app](git.md)
