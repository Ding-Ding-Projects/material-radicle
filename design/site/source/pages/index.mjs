import { home } from './home.mjs';
// file: [page of the canvas, name, width, height, content, sticky note, options]
export const BOARDS = {
  'Main.dc.html': ['home', 'Home', 1440, 5200, home, 'Home on a wide screen. Try: Pause motion, the three patch steps, Copy. Tweaks: accent, motion, dark. Not built: Chinese copy is drawn in Settings only.'],
  'HomePhone.dc.html': ['home', 'Home, phone', 390, 6400, home, 'The same page at 390. The header stays one row and the menu opens as a sheet. Peers overlap so all three stay in view.'],
  'HomeDark.dc.html': ['home', 'Home, dark theme', 1440, 5200, home, 'Dark theme. Same markup, other tokens. The Git band steps up a surface so it still reads as its own band.', { dark: true }],
};
export const PAGES = [['home', 'Home'], ['learn', 'Docs and guide'], ['use', 'Features, download and hosting'], ['site', 'Canvas and settings']];
