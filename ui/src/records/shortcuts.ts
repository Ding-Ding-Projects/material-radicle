// The one list of keyboard shortcuts. The keys are bound from it and menus print from it, so
// the two cannot drift apart.
export interface Shortcut { id: string; shown: string; aria: string; label: string; match: (e: KeyboardEvent) => boolean }
const key = (e: KeyboardEvent) => e.key.toLowerCase();

export const SHORTCUTS: Shortcut[] = [
  { id: 'palette', shown: 'Ctrl+Shift+F', aria: 'Control+Shift+F', label: 'palette.placeholder', match: (e) => e.ctrlKey && e.shiftKey && key(e) === 'f' },
  { id: 'access', shown: 'Alt+Shift+A', aria: 'Alt+Shift+A', label: 'help.access', match: (e) => e.altKey && e.shiftKey && !e.ctrlKey && e.code === 'KeyA' },
  { id: 'closeTab', shown: 'Ctrl+W', aria: 'Control+W', label: 'tabs.close', match: (e) => e.ctrlKey && !e.shiftKey && key(e) === 'w' },
  { id: 'reopenTab', shown: 'Alt+Shift+T', aria: 'Alt+Shift+T', label: 'tabs.reopen', match: (e) => e.altKey && e.shiftKey && !e.ctrlKey && e.code === 'KeyT' },
];
export const shortcut = (id: string): string => SHORTCUTS.find((s) => s.id === id)!.shown;
/** The id of the shortcut this key press means, if any. */
export const pressed = (e: KeyboardEvent): string | undefined => SHORTCUTS.find((s) => s.match(e))?.id;
