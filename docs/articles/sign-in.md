---
title: Sign in and protect the host
title_yue: 登入同保護主機
summary: The owner account of a host, and what it guards.
summary_yue: 主機嘅擁有人戶口，同埋佢守住啲乜。
category: run
order: 2
features: docker-host
---

## What it does

A Material Radicle host has exactly one account, its owner. Actions that change something (opening an issue, pushing, merging, seeding) always need the owner to be signed in. Reading is open unless the owner decides otherwise.

## How to do it

1. Open the **Account** page of the host.
2. On a new host, choose a name (letters, digits, dots, dashes or underscores, up to 64) and a password of at least 10 characters. This creates the owner.
3. Later, sign in on the same page. Use it to change the password or to sign out.
4. Turn on **Require sign-in to read** if visitors should not see repositories, issues or patches.

In the Windows app, add the host on the **Hosts** page. You type the password in a separate window that belongs to the app, and the page never sees it.

## Settings

- **Require sign-in to read**: off by default.
- `ALLOWED_ORIGINS`: needed only when the app is served from a different address than the host.

## What can go wrong

- **"This host already has an owner."** Sign in with that account. There is no second account.
- **Too many attempts.** Sign-in is limited for 15 minutes after repeated tries.
- **You were signed out.** A session ends after 24 hours without use, after 7 days, or when the host restarts. In the desktop app, leave **Stay signed in on this computer** ticked when you sign in: the app then signs in again by itself. It keeps your name and password encrypted for your user account on that computer, never offers them to a different host at the same address, and removes them when you sign out. A browser always asks again.
- **Forgotten password.** There is no reset page. Whoever controls the host machine can remove the saved owner file in the data folder and create the owner again.

## Security

Sessions use an HttpOnly, same-site cookie, and changes also need a matching anti-forgery token. Over plain HTTP the password crosses the network unprotected, so use HTTPS outside a network you trust. The account protects the app; it does not change who may replicate your repositories over Radicle.

## How it was checked

The server tests in `server/test/auth.test.mjs` and `hardening.test.mjs` cover registration, sign-in, limits, request origins and tokens, and run in CI.

## Next steps

- [Run your own Docker host](docker-host.md)
- [Use the Windows app](windows-app.md)
