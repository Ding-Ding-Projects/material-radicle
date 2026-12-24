# Building from source

You need Node.js 20 or newer.

```
npm ci
npm run check
npm run build
```

`npm run check` checks the public wording, runs the tests of the app, server and desktop parts, and builds.

| Folder | What is there |
| --- | --- |
| `ui/` | The web app |
| `server/` | The host server and its allow-list of actions |
| `desktop/` | The Windows app |
| `docker/`, `appliance/` | The Docker image and the appliance build |
| `docs/` | The documentation shown on the website |
| `scripts/site/` | The website build |

The website is built with `node scripts/site/build.mjs` after `npm run build -w ui`.
On Windows, `build.bat` builds the project and `build-installer.bat` makes the installer and the portable file.
