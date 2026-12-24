---
title: Read your inbox
title_yue: 睇收件匣
summary: Notifications from your node, and the raw collaborative objects behind them.
summary_yue: 節點俾你嘅通知，同背後啲協作物件。
category: work
order: 3
features: rad-inbox, rad-cob
---

## What it does

Your node records what changed in the repositories it follows. The **Inbox** page shows those records. Collaborative objects are the signed data that issues, patches and identity documents are made of, and the app can list them by type.

## How to do it

1. Open **Inbox**.
2. Press **Open** to read an entry, which also marks it as read.
3. Use **Mark read** or **Clear** on one entry, or **Clear all**.

The **Notifications** page is different: it lists messages from the app itself, such as a finished action.

## Settings

The inbox comes from your own node, so it needs a host or the desktop app with `rad`.

## What can go wrong

If some of the output cannot be read into a list, the page says so and shows the original text.

## Security

Clearing everything always asks first.

## How it was checked

The live test reads, opens and clears the inbox and lists collaborative objects.

## Next steps

- [Work with patches](patches.md)
- [Track issues](issues.md)
