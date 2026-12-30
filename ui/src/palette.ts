// Ctrl+Shift+F: one search over pages, settings, repositories and actions.
import { api, RepoSummary } from './api';
import { buildCommands } from './commands';
import { openCatalog } from './catalog';
import { openPaletteWith } from './palette-core';

let repos: RepoSummary[] = [];

export const openPalette = (): void => openPaletteWith({
  commands: () => buildCommands(repos, { newTab: openCatalog }),
  more: (redraw) => { api.repos('all').then((r) => { repos = r; redraw(); }, () => {}); },
});
