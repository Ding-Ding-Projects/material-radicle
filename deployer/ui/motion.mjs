// The app's movement modules, set up for this window: rows find their place, and a new step or screen
// slides in from the side you are heading to.
import { configure, play, timing, toTiming } from '../../ui/src/motion/play';
import { moving } from '../../ui/src/motion/list';
import { motionVars, shipped, DEFAULT_MOTION } from '../../ui/src/motion-model';

const still = () => document.documentElement.dataset.motion === 'reduced' || document.documentElement.dataset.look === 'plain';
configure((kind) => (still() ? null : toTiming(shipped(kind))));
for (const [name, value] of Object.entries(motionVars(DEFAULT_MOTION).vars)) document.documentElement.style.setProperty(name, value);

let shown = null;
/** place is [name, order]: a later order slides in from the right. */
export function movingScreen(root, [name, order], redraw) {
  const was = shown;
  shown = [name, order];
  if (!was) { redraw(); return; }
  if (was[0] === name) { moving(root, redraw); return; }
  redraw();
  const main = root.querySelector('#main');
  const far = 40 * (timing('tabs')?.amount ?? 0) * (order < was[1] ? -1 : 1);
  play(main?.firstElementChild, 'tabs', [{ transform: `translateX(${far}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }]);
}
