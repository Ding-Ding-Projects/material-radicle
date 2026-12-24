# Handoff: deploy app boards

27 boards on 9 pages for the one-click deploy app in `deployer/`. Edit `tools/boards/*.mjs`, then run `tools/build.mjs`. Do not edit `canvas/` by hand.

## The idea

One shape repeats: the route. It lists what a deployment is made of, from top to bottom, and ends at the address the person opens. It is the summary on the options screens, the progress while deploying, the result, and the record of how far a failed run got. A dashed stop is not real yet. The address becomes a link only after it has answered.

## Boards

| Page | Board file | Screen |
| --- | --- | --- |
| Start a deployment | `Main` | Choose a target |
| | `Docker-Options` | Docker on this computer |
| | `SSH-Options` | Docker over SSH. Tweak `hostKey`: new, changed |
| | `Plan-Review` | Plan with exact commands |
| Progress and result | `Progress`, `Success`, `Failure` | The run and its two endings |
| Instances | `Instances`, `Instance-Details`, `Remove-Instance` | List, logs and update, removal |
| Virtual machines | `VM-Options` | VMware and VirtualBox |
| USB drive and Raspberry Pi | `USB-Drive` | Drive choice and typed erase confirmation |
| | `Raspberry-Pi`, `Pi-First-Boot` | Options, then finding its address |
| | `Write-Progress` | Tweak `phase`: write, verify |
| Amazon Web Services | `AWS-Sign-In` | Tweak `session`: active, expired |
| | `AWS-Plan`, `AWS-Result` | Price and exposure, then link and SSH |
| | `AWS-Question` | The question before paying: `ui/bill.mjs`, figures from `src/targets/aws-bill.mjs` |
| Settings and source | `Settings`, `Included-Source` | |
| Empty, offline and missing tools | `Empty`, `Offline`, `Tool-Missing` | Tweak `problem`: stopped, not installed, too old |
| Small window, 900 x 640 | `Small-Target`, `Small-Options`, `Small-Plan`, `Small-Instances` | The same bodies in the smallest window |

Every board has the tweaks `accent`, `motion` and `dark`, with the same names as the main app. Colours are the `--md-sys-color-*` tokens in `tools/lib.mjs`.

## Rules the screens depend on

- One filled button on a screen. It names the action and the target: `Erase disk 3 and write`, `Remove, keep the data`.
- A locked button stays a real disabled button, and the main process checks the condition again.
- A result says what was checked, when and from where.
- A failure shows the step, exit code, command with secrets masked, last output, and one suggested way forward.
- After every success, the main button opens the host to create the owner account. The first person to register becomes the owner.
- Removal lists what goes and what stays. Deleting data needs a separate choice and the typed name.
- At 980 px and below, the navigation becomes narrow and second lines of dense rows go away. At 680 px and below, everything is one column.

## Needs a decision

1. **Raspberry Pi.** The published container image and the appliance are built for PC processors only, so neither starts on a Pi. The board writes Raspberry Pi OS and builds the host on the Pi at first start. That is slow and needs the internet. Publishing an ARM image would remove both problems. The 30 minute figure is a guess that nobody has measured.
2. **AWS default.** The board selects a private SSH tunnel. The two other choices send sign-in details over plain HTTP. HTTPS is not designed here.
3. **Docker default.** `Devices on my network` is selected first. Anyone on that network could register before the owner does. `This computer only` is the safer default.

## Not designed

- Instance details for virtual machines, a Raspberry Pi and AWS. Only the Docker over SSH version is drawn.
- Removal of an AWS instance, where the server, disk, address, firewall group and key must all be named.
- The plan screen for a virtual machine, and a mismatch found while reading a drive back.
- Cantonese or any other language. All text is English.
- Moving between windows and a tray icon.

## Known debt

- `tools/preview-runtime.js` started as a copy of the one used for the main app boards. It is only for local rendering. Keep one copy when both sets are on the main branch.
- Icons and fonts load from Google Fonts on the boards. The app must bundle them, because its content policy blocks remote files.
