import { article } from './article.mjs';
import { docs } from './docs.mjs';
import { download } from './download.mjs';
import { featuresPage } from './features.mjs';
import { guide } from './guide.mjs';
import { host } from './host.mjs';
import { home } from './home.mjs';
import { settings } from './settings.mjs';
import { showcase } from './showcase.mjs';

export const PAGES = [['home', 'Home'], ['learn', 'Docs and guide'], ['use', 'Features, download and hosting'], ['site', 'Canvas and settings']];
// file: [page of the canvas, name, width, height, content, sticky note, options]
export const BOARDS = {
  'Main.dc.html': ['home', 'Home', 1440, 5200, home, 'Home on a wide screen. Try: Pause motion, the three patch steps, Copy. Tweaks: accent, motion, dark. Not built: Chinese copy is drawn in Settings only.'],
  'HomePhone.dc.html': ['home', 'Home, phone', 390, 6400, home, 'The same page at 390. The header stays one row and the menu opens as a sheet. Peers overlap so all three stay in view.'],
  'HomeDark.dc.html': ['home', 'Home, dark theme', 1440, 5200, home, 'Dark theme. Same markup, other tokens. The Git band steps up a surface so it still reads as its own band.', { dark: true }],
  'Docs.dc.html': ['learn', 'Documentation home', 1440, 2600, docs, 'Tasks first: the page asks what you want to do. Try the search, the Regex builder and the five words. Only Review a patch is written; the other rows open it as the template.'],
  'Article.dc.html': ['learn', 'Article', 1440, 3000, article, 'A guide with contents as a wire of steps. Try: In the app or Command line, and Done, which fills the stop in the contents. Not built: saved progress.'],
  'ArticlePhone.dc.html': ['learn', 'Article, phone', 390, 5000, article, 'The same article at 390. Contents fold into one row.'],
  'Guide.dc.html': ['learn', 'How a patch travels', 1440, 1900, guide, 'Interactive guide. Try: step through it, then switch to Alice goes offline and step again. The story changes, because the other copies are enough.'],
  'Features.dc.html': ['use', 'Features', 1440, 3000, featuresPage, 'Every feature with its real state. Try: search a rad command, In part, an area, or Regex. The marks above follow the filter. Text and numbers come from docs/FEATURES.md.'],
  'Download.dc.html': ['use', 'Download', 1440, 2400, download, 'Pick what you have, get one answer. Try all four. The deploy app files are listed, with what it cannot do yet. Release names and sizes are the ones current when drawn; the site reads them at build time.'],
  'Host.dc.html': ['use', 'Host it yourself', 1440, 3000, host, 'The command writes itself. Try: the name, My network (it warns: create the owner account first), and No for peers. The default keeps the app on one computer.'],
  'Canvas.dc.html': ['site', 'Design canvas', 1440, 6000, null, 'Shows every board from the same list that builds them. Try: Whole page. Not built: links to the published canvas, which does not exist yet.'],
  'Settings.dc.html': ['site', 'Site settings', 1440, 1800, settings, 'Every control works on this board: language, size, theme, colour, plain look, motion and reset. Search has its own Regex builder. Not built: saving, and Chinese on the other pages.'],
};
/** Content for a board; the canvas page needs the finished list and the measured sizes. */
export const contentOf = (file, sizes) => BOARDS[file][4] ?? showcase(BOARDS, PAGES, sizes);
