# Rehearsal

**Gold.** None copied. The rehearsal follows the Stageshow method (look, fix the largest fault,
look again), but its examples are marketing scenes in React and these are working screens.

**Beats.** Each board opens once: the page is there, panels rise 8px in turn, dialogs grow from where
they open, and it stops within about a second. Git-Graph also draws its lines. A running node and
running work keep moving, and the main button has a light that passes over it.

**Captured.** All 42 boards at full width, and all 39 page boards at 360px. The three phone boards are
360 by 780. Entrance pictures at 0, 100, 250, 450 and 900 ms and a dark picture were saved for every
board, and looked at for the ones named under Review.

**Gate.** `node design/tools/render.mjs` ends with "No faults found" for all 42 boards. It checks
sideways scroll, content past the edge, cut text, contrast in light and dark, type under 11px, names
on controls, touch targets of 44px or more at 360px, one page heading, one filled button, faded
panels, motion off, reduced motion, every button pressed once, and script errors.

**Film.** The Stageshow film script and its gate did not run. The script needs `playwright-core`,
which is not installed, and it measures React `.ss-stage` scenes, which these boards are not.
`render.mjs --film-dir <folder>` takes its place for the entrance only.

**Review.** Looked at by eye by the author: every full width frame, every 360px picture, seven
dark boards (Main, Settings, Website, Git-Graph, Hunk-Staging, Conflict-Resolver
and Patch-Revision-Diff), and the entrances of Git-Graph and
Command-Palette. No second person reviewed them.

Found and fixed:

- Dialogs ran past the edge at 360px. They now take the whole page there.
- Repository counts had no words at 360px. They now say issues, patches and seeding.
- The search box disappeared at 360px with nothing in its place. A search button is there now.
- Inbox rows used five lines at 360px. They use three.
- Dark boards had white tick boxes and swatches.
- Pictures were taken while panels were still fading in.
- Two notes said the host has an access token. It does not.

**Assumptions.** The accent Tweak stands in for the seed colour. Sizes and names come from `ui/src`
as it was when the boards were drawn. Commands come from the help and output of the installed Radicle
version.

**Unresolved.** At 360px the page boards keep the app's scrolling bottom bar; Phone-Navigation shows
the replacement. Wide diffs scroll sideways in the page boards and wrap only in Phone-Patch.

**Not checked.** The real canvas runtime. Firefox and Safari. A screen reader. Text at 200%.
Cantonese text, which is longer or shorter in places. Accent colours other than the default. Widths
between 360px and 1440px.

## Who holds a copy, added later

Ten boards. `render.mjs` finds no faults in them. The author looked at every frame, five boards at
360px, the dark Eating-Bar, and the stalled, finished, private, older version, other computer, search
and no match states. Fixed on the way: the running-work spinner turned while nothing ran, an old Yes
was still shown when the host was gone, the private state had a question mark, the first message covered
the phone bar, and one repository had two different states on the same page. Not checked: the real
canvas runtime, a screen reader, 200% text, and a second person's opinion.
