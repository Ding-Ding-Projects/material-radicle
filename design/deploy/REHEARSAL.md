# Rehearsal

How the deploy app boards were checked, what was found, and what was not checked.

## How to run it again

```
node design/deploy/tools/build.mjs
node design/deploy/tools/render.mjs
```

`render.mjs` opens every board in a headless browser (Edge or Chrome) with its own throwaway profile, saves one frame per board in `design/deploy/frames/`, and stops with exit code 1 if a check fails. It needs no packages. Fonts come from Google Fonts, so it needs the internet.

Useful options: `--size 900x640`, `--set dark=true`, `--set motion=false`, `--reduced`, `--click "Cancel"`, `--support path/to/support.js`, and board names.

## What each run checks

- Every value in the template resolves, and the page reports no error.
- No text is cut off, no control sits outside the window or its column, and the page never scrolls sideways.
- Text contrast, repeated ids, and at most one filled button on a screen.
- How far a screen scrolls, printed so a person can judge it.

## Runs

| Run | Boards | Result |
| --- | --- | --- |
| Board size, light | 27 | Pass |
| Dark | 27 | Pass |
| Motion switch off | 27 | Pass |
| Reduced motion requested by the system | 27 | Pass |
| 900 x 640 | 27 | Pass |
| 450 x 320, which is 900 x 640 at 200% | 27 | Pass |
| A published canvas runtime instead of the preview one | 27 | Pass |
| One click on each of 13 boards: dialogs, choices, warnings | 13 | Pass |
| Other values of the State tweaks | 5 | Pass |

The frames were also read by eye, some at full size and the rest in contact sheets.

## Faults found and fixed

- The progress list was squeezed and its last steps disappeared at 900 x 640. Sections no longer shrink, and the check now catches text cut off from below.
- At 200% the button bar covered half of the window. It now follows the content when the window is that short.
- White radio buttons on dark screens. The boards now ask the browser for dark controls.
- The instance table lost its rows in the preview runtime, because a browser moves unknown tags out of tables.
- The create button on the AWS plan, and the erase button on the USB screen, were links for a while, so their lock did nothing. A locked button can no longer be written as a link. The build stops instead.
- The risk checkbox for a public AWS server opened below the fold. The board is taller, and the builder must scroll it into view.
- The address in an instance row broke in the middle at the smallest window.

## Stageshow

The Stageshow principles were used: one thing to notice on each screen, motion only where it explains a change, and a rest state that reads without motion. Its filming script was not run. It films stages built with its own React kit, and these boards are plain canvas pages, so its gate says nothing about them. There is no film and no frame-by-frame motion review. The motion was judged from its end state, with motion on, off and reduced.

## Not checked

- A screen reader, and a full pass with the keyboard only. The boards use native radio buttons, checkboxes, tables and labels, but nobody listened to them.
- The published canvas page itself. Publishing is a separate step.
- Any real deployment. Every address, price, size and time on the boards is sample data.
