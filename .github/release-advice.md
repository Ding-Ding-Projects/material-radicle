**Updating is advised.** This build fixes problems found in an audit of the game servers and the machine tools in earlier builds:

- A test machine's answer file could erase the disk of a real PC started from the same media by mistake. It now stops on anything that is not a VMware machine.
- Game server add-ons started with the host's full settings, so they could read the host's Radicle key. The game now gets none of them.
- Stopping a machine, snapshot changes and disk changes that need Windows' permission are now asked about by the app itself.

Update the desktop apps with this release, and update the host with the Update button in the app or in Material Radicle Deploy.
