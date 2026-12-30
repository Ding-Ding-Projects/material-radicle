// One entry of the search, and the recently used ones.
import { settings } from './settings';

export interface Command { id: string; group: 'pages' | 'settings' | 'actions' | 'repos'; label: string; detail?: string; words?: string; other?: string; run: () => void }

export function remember(id: string): void {
  settings.set({ recentCommands: [id, ...settings.get().recentCommands.filter((x) => x !== id)].slice(0, 8) });
}

/** With nothing typed, the recently used commands come first, newest first. */
export function withRecents(list: Command[], recent: string[]): { command: Command; recent: boolean }[] {
  const first = recent.map((id) => list.find((c) => c.id === id)).filter((c): c is Command => !!c);
  return [...first.map((command) => ({ command, recent: true })), ...list.filter((c) => !first.includes(c)).map((command) => ({ command, recent: false }))];
}
