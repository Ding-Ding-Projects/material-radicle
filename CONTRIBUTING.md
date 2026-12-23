# Contributing

Thanks for helping with Material Radicle.

- **Build:** `npm ci`, then `npm run check` (public-language check, tests, build). On Windows, `build.bat --run` builds and starts the desktop app.
- **Tests:** add or change a test with every change. Network and Git actions are also covered by the live node test (`.github/workflows/live-test.yml`), which runs two real Radicle nodes on an isolated network.
- **Design:** the boards in `design/` are generated; change `design/tools/boards/*.mjs`, then run `node design/tools/build.mjs`.
- **Plain words:** this repository is public. Use ordinary words in code, commits, docs and pages.
- **Licence:** contributions are under the MIT licence with the additional terms in `LICENSE`, including the Dim Sum clause and the feature clauses.
- **Pull requests:** keep them small, describe what a reader would see before and after, and keep CI green.
