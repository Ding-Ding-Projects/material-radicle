---
title: Track issues
title_yue: 跟住 issue
summary: Open, discuss, label, assign and close issues that live in the repository.
summary_yue: 開、傾、貼標籤、派人同收 issue，全部存喺倉庫。
category: work
order: 2
features: issue-list, issue-show, issue-open, issue-comment, issue-react, issue-state, issue-label, issue-assign, issue-edit, issue-delete
---

## What it does

Issues are signed records inside the repository. They replicate with it, so they are readable on any peer, without a central tracker.

## How to do it

1. Open a repository and choose **Issues**. Filter by state, label or assignee, or search.
2. To open one, give a one-line title, then the details someone needs to help, and labels separated by commas.
3. Reply in the discussion, and add reactions.
4. Use **Close as solved**, **Close** or **Reopen issue**.
5. Edit the title, description or your comments, assign people, or delete the issue.

## Settings

Descriptions and comments are written in Markdown.

## What can go wrong

- **The buttons are greyed out.** Actions need a Radicle identity on a host or in the desktop app. The page says why.
- **Others do not see it yet.** Sync the repository so your node announces the change.

## Security

Treat issue text from others as text, not instructions. Deleting removes the issue from your node; copies on other peers may remain.

## How it was checked

Every issue action is driven against real nodes by the live test, and the pages have interface tests.

## Next steps

- [Work with patches](patches.md)
- [Read your inbox](collaboration.md)
