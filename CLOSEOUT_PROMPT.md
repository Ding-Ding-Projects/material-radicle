# Closeout prompt

Copy the block below into a new session to continue. State as of 2026-12-23 16:45 EST.

```text
Continue Ding-Ding-Projects/material-radicle (public). Goal: finish the app, the deploy app, GitHub
mode, the website and the remaining required features, landing small checked pieces on main often.

ON MAIN
- New repository page (#/git/new), "Set up now" and "Update now" in the desktop app (desktop/src/setup.mjs).
  Tried in the packaged app against a real container. Installing Docker itself was only tested with stand-ins.
- The installers carry the app's own name and icon (scripts/brand-exe.mjs); before, shortcuts said "Electron".
- Radicle and Git pages, patches, reviews, hosting and sign-in. The first account registered owns the
  host; there is no setup code.
- New Settings page and shared modern look (audited).
- Material Radicle Deploy (deployer/): rebuilt window; Docker here, Docker over SSH, VMware, VirtualBox.
- New website with docs, wiki, feature list, guide, download and hosting pages.
- Host image on Debian 13 and appliance on Ubuntu 26.04, because Radicle 1.11 needs Git 2.47 or later.
  Release checks need the node to report "running".

NOT CHECKED YET
- The website and deploy window have been audited, but with a fake Docker engine and without a keyboard-only pass.
- The Ubuntu 26.04 appliance booted with a running node in its release check on 5f968c7. Do not use release appliance-51.
- No real deployment has ever been made with the deploy app (stand-in tools only).
- The installed Windows apps have not been opened on a real desktop.

UNFINISHED BRANCHES (pushed; none of this is on main)
- work/github-build   GitHub mode, built, audit half done. Conflicts with the new look in about 15
                      ui/src files. Merge main into it first; keep main's look and its wording and pages.
- work/deploy-aws     Both AWS targets, tested against a fake account. Conflicts in deployer/ui.
- work/deploy-flash   USB and Raspberry Pi targets and the arm64 image. Conflicts in deployer/ui, and
                      check deployer/src/appliance/index.mjs keeps one implementation.
- work/feat-workspace Extensions and other workspace features, partly built.
- work/feat-personal  Appearance editor, locks, authenticator, narrator and more, partly built.
- work/feat-records   History, exports, help and tours, partly built.
- work/feat-tools     File converter, Base64 and JSON tools: boards only.
- work/feat-api       API client and Ollama: boards only.
- work/feat-machines  Test machines and installer builders: boards partly drawn.
- work/feat-servers   Minecraft servers: boards partly drawn.
The tip of most of them is a recovery commit that has not been through a full check.

THEN
- Chinese text for the many pages outside Settings that are still English only.
- Parts of the GitHub mode boards not built: Go to file, Viewed boxes, Author and Newest filters, the
  full Your server page.
- `rad node sessions` is deprecated in Radicle 1.11; move to `rad node status`.
- PDF edition check, wiki sync, signing decision, release notes and the remaining required features.

RULES
- npm run check must exit 0 before a merge. Compare screens with design/ boards at 1440 and 360.
- Headless Edge needs --no-first-run --disable-sync --disable-features=msImplicitSignin.
- Never write a real disk, sign in to or create anything in AWS, or start a virtual machine without the
  owner's explicit yes.
```
