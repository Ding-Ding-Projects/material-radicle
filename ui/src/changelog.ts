// What changed, with the commit that made each change. A test checks every commit exists.
export type ChangeKind = 'added' | 'changed' | 'fixed' | 'security';
export interface Change { kind: ChangeKind; text: string; sha?: string }
export interface Release { version: string; date: string; items: Change[] }

export const REPOSITORY = 'https://github.com/Ding-Ding-Projects/material-radicle';

export const CHANGELOG: Release[] = [
  // Entries for the work after 0.1.0 are added here as each commit lands.
  { version: '0.1.186', date: '2026-12-30', items: [
    { kind: 'added', text: 'For the curious: small files below the progress of a job that say how far it is. They hold counts and times only.', sha: '1f5830935685e3e457840cd840e5dc1ced7a2b88' },
    { kind: 'fixed', text: 'The deploy app draws its right-click menu, tour and explanations in the same look as the rest.', sha: '1f5830935685e3e457840cd840e5dc1ced7a2b88' },
  ] },
  { version: '0.1.185', date: '2026-12-30', items: [
    { kind: 'added', text: 'Codex reset meter: the last global reset, a community estimate and your own two windows. The times you type stay on this device.', sha: 'd8948e5d361ac78db200b704f64aa678847f3064' },
    { kind: 'added', text: 'The deploy app has the search, right-click menu, accessibility tools, colours, locks, narrator, schedules, tour and first setup of the main app.', sha: 'd8948e5d361ac78db200b704f64aa678847f3064' },
    { kind: 'changed', text: 'A button that is off can be reached in the deploy app and says why.', sha: 'd8948e5d361ac78db200b704f64aa678847f3064' },
  ] },
  { version: '0.1.181', date: '2026-12-28', items: [
    { kind: 'changed', text: "Google's Material 3 look in the app: its colours, shapes, type, icons and motion.", sha: '91e9ea9d07e64a01a8c7675e22b535d72c194f36' },
    { kind: 'changed', text: 'The same look in the deploy app and the sign-in window, and a light on every main button.', sha: '7d20ae4568d5cf713b60c5befd7922be12bff689' },
  ] },
  { version: '0.1.1', date: '2026-12-23', items: [
    { kind: 'added', text: 'New repository button: makes the folder, a README and a first commit, and shares it with Radicle.', sha: 'd904a7f0ab61234e3a43ff625e696901fd0e77af' },
    { kind: 'added', text: 'Set up now: one click installs what is missing, starts a Radicle host and signs you in.', sha: 'd904a7f0ab61234e3a43ff625e696901fd0e77af' },
    { kind: 'changed', text: 'Update now replaces an older host and keeps its data.', sha: 'd904a7f0ab61234e3a43ff625e696901fd0e77af' },
    { kind: 'fixed', text: 'The Windows installer now uses the app name and icon, and the app opens when setup ends.', sha: 'd904a7f0ab61234e3a43ff625e696901fd0e77af' },
    { kind: 'added', text: 'The Repositories, New repository and Hosts pages say whether this computer has to stay on for repositories to work.', sha: 'b1168f4d80490f0608075f12e14f6ee21d9dac24' },
    { kind: 'added', text: 'Tools page: an API client that sends through your host to addresses you allow, and local Ollama models.', sha: '466a4ac34fb6104581d052f3dce50668f2ea7ad4' },
    { kind: 'security', text: 'Saved secrets stay hidden when a server echoes them back encoded, and exports check more places for typed-in secrets.', sha: '81a53ece5e3eeddc742131f6f20b4427496cea05' },
  ] },
  { version: '0.1.0', date: '2026-12-23', items: [
    { kind: 'added', text: 'Browse a Radicle node, its repositories, source, commits, issues, patches and peers.', sha: 'b34c15e61216457f47893ab7860cd2e42687e8ca' },
    { kind: 'added', text: 'Tabs, notifications, command palette, settings search and regex search.', sha: 'd7f194dac500e97ad993f74eb59fe1ced1c48a86' },
    { kind: 'added', text: 'Git pages with a graph, line staging and conflict tools.', sha: 'c0cb9d8b0804b9c299cba9069cbcc794850dc742' },
    { kind: 'added', text: 'Connect the desktop app to remote hosts and to a local Docker host.', sha: 'a04512d0c25a5a2440912bd431637c066776ec68' },
    { kind: 'security', text: 'Actions on a host need a signed-in person.', sha: 'a2d1d810a47fad08bae4a4a35e2ced07a0106fdd' },
    { kind: 'security', text: 'Holes found in a review of the host are closed.', sha: 'e56baf93213d226b27e2bdc606e5f2ad1aae996c' },
    { kind: 'fixed', text: 'Branch and tag lists show again.', sha: '732282d6fd7f8596443c61bdbedeff337579ba59' },
    { kind: 'fixed', text: 'The Source and Commits pages no longer fail while drawing.', sha: 'd5d82d4770d451191c71f3048a1abadd5cbc9630' },
  ] },
];
