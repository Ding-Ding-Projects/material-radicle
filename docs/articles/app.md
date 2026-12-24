---
title: Find your way around and make it yours
title_yue: 搵路同改成你鍾意嘅樣
summary: Search everything, tabs, shortcuts, languages, looks, sound and backups.
summary_yue: 乜都搵得到、分頁、快捷鍵、語言、外觀、聲音同備份。
category: app
order: 1
features:
---

## What it does

The **New repository** button on the Repositories page makes a folder with a README and a first commit and shares it with `rad init`; see [Share and copy repositories](repositories.md).

One app holds Home, Repositories, Inbox, Notifications, Git, Nodes, Identity, Account, Hosts, History, Changelog, Help and Settings, each in its own tab.

## How to do it

| Keys | Action |
| --- | --- |
| `Ctrl+Shift+F` | Search pages, settings, repositories and actions |
| `Ctrl+W` | Close the current tab |
| `Alt+Shift+T` | Reopen a closed tab |

Right-click a tab for more choices, including pinning. On a narrow screen the main pages move to a bottom bar.

Every search box takes plain text by default. Turn on Regex for a regular expression, or open the builder to put one together from pieces. A pattern that runs too long is stopped, so the page does not freeze.

## Settings

- **Look:** theme, theme colour, density, text size, motion, and a plain look with your system's own controls.
- **Language:** English, Hong Kong Cantonese or both, with a playfulness level from 1 to 5 for each. Some page text is English only.
- **Your own words:** load a JSON file of wording. It stays on this device.
- **Sound:** action sounds and reading events aloud, both optional.
- **Time:** time zone and clock.
- **Schedules:** switch look, theme, language or density at set times.
- **School mode:** English only and serious wording, locked with a PIN. It is a convenience lock, not a security boundary.
- **Data:** back up, restore and reset.

## What can go wrong

- A settings file must be version 1 JSON of at most 256 KiB.
- School mode needs `https` or `localhost` to protect its PIN.

## Security

Settings are stored in your browser. The History page lists the changes you made in the app and is kept on the device.

## How it was checked

Interface tests cover the shell, settings and search.

## Next steps

- [Run your own Docker host](docker-host.md)
- [Browse code and history](browse.md)
