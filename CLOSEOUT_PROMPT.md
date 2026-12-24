# Continue Material Radicle

Updated 2026-12-24 14:15 EST. Read `ROADMAP.md` first: a tick there means the work is on `main` and passed its checks.

```
Continue Material Radicle in Ding-Ding-Projects/material-radicle. Work on main, in small commits, with
English and written Cantonese messages in ordinary professional wording. Before each push run
"npm run check", "node scripts/site/build.mjs" and "node scripts/site/check-links.mjs", then read the
remote branch back. Every new design board needs a line in scripts/site/canvas-boards.json. Every
movement in a stylesheet needs a kind from ui/src/motion-model.ts and an off rule. Tests never reach
the network.

Unfinished, in this order:
1. work/polish: the AWS payment question with monthly amounts, tab buttons on the tab row, a shorter
   navigation rail, Cantonese on every page. Being finished; not merged and not audited.
2. work/feat-machines: virtual disks and existing VMware machines, a first part only. It attaches disks
   and starts machines, so merge it only after an independent audit. Installer builder, host builder
   and quick pack are drawn, not built.
3. work/feat-servers: boards are on main; nothing is built.
4. Raspberry Pi image: it boots to a login prompt in the check, but material-radicle.service never
   starts. appliance/boot-arm64.sh now prints the image's own journal; read the newest "Appliance
   image" run, fix the cause, and do not call the image usable before that check passes.
5. Public seeds did not take a new public repository, from a build server or from a home host. The
   connection is dropped soon after the announcement. The cause is not known.
6. Never done for real: a deployment to each target, an update from one numbered release to the next
   in the installed Windows app, and the newer pages in that app.

Rules that hold: the first account registered owns a host and there is no setup code. Never write a
physical disk, start a virtual machine, spend money in AWS or accept a licence for the owner. No
secrets, private links or machine paths in this repository.
```
