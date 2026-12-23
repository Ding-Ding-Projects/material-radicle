import { article } from './article.mjs';
import { docs } from './docs.mjs';
import { guide } from './guide.mjs';
import { home } from './home.mjs';
// file: [page of the canvas, name, width, height, content, sticky note, options]
export const BOARDS = {
  'Main.dc.html': ['home', 'Home', 1440, 5200, home, 'Home on a wide screen. Try: Pause motion, the three patch steps, Copy. Tweaks: accent, motion, dark. Not built: Chinese copy is drawn in Settings only.'],
  'HomePhone.dc.html': ['home', 'Home, phone', 390, 6400, home, 'The same page at 390. The header stays one row and the menu opens as a sheet. Peers overlap so all three stay in view.'],
  'HomeDark.dc.html': ['home', 'Home, dark theme', 1440, 5200, home, 'Dark theme. Same markup, other tokens. The Git band steps up a surface so it still reads as its own band.', { dark: true }],
  'Docs.dc.html': ['learn', 'Documentation home', 1440, 2600, docs, 'Tasks first: the page asks what you want to do. Try the search, the Regex builder and the five words. Only Review a patch is written; the other rows open it as the template.'],
  'Article.dc.html': ['learn', 'Article', 1440, 3000, article, 'A guide with contents as a wire of steps. Try: In the app or Command line, and Done, which fills the stop in the contents. Not built: saved progress.'],
  'ArticlePhone.dc.html': ['learn', 'Article, phone', 390, 5000, article, 'The same article at 390. Contents fold into one row.'],
  'Guide.dc.html': ['learn', 'How a patch travels', 1440, 1900, guide, 'Interactive guide. Try: step through it, then switch to Alice goes offline and step again. The story changes, because the other copies are enough.'],
};
export const PAGES = [['home', 'Home'], ['learn', 'Docs and guide'], ['use', 'Features, download and hosting'], ['site', 'Canvas and settings']];
