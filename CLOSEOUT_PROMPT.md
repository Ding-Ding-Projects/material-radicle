# Continue Material Radicle

Updated 2026-12-24 15:15 EST. Read `ROADMAP.md` first: a tick there means the work is on `main` and passed its checks.

```
Continue Material Radicle in Ding-Ding-Projects/material-radicle. Work on main, in small commits, with
English and written Cantonese messages in ordinary professional wording. Before each push run
"npm run check", "node scripts/site/build.mjs" and "node scripts/site/check-links.mjs", then read the
remote branch back. Every new design board needs a line in scripts/site/canvas-boards.json. Every
movement in a stylesheet needs a kind from ui/src/motion-model.ts and an off rule. Tests never reach
the network.

Unfinished, in this order:
1. work/feat-machines, second part: other disk formats, snapshots, new test machines, installer
   builder, host builder and quick pack. The boards and a first part are on main. Merge only after
   an independent audit, because it changes disks and machines.
2. work/feat-servers, second part: add-ons, worlds, schedule, other server types, and Java in the
   container image. The first part is on main and has only met a stand-in for Java.
3. Cantonese for the help articles, documentation, wiki and board names.
4. The Raspberry Pi image starts and answers in an emulator. It has not been on a real Raspberry Pi.
5. Public seeds did not take a new public repository, from a build server or from a home host. The
   connection is dropped soon after the announcement. The cause is not known.
6. Never done for real: a deployment to each target, an update from one numbered release to the next
   in the installed Windows app, and the newer pages in that app.

Rules that hold: the first account registered owns a host and there is no setup code. Never write a
physical disk, start a virtual machine, spend money in AWS or accept a licence for the owner. No
secrets, private links or machine paths in this repository.
```
