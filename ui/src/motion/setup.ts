// Hands the person's motion choices to the movement engine, and reports what really happened.
import { settings } from '../settings';
import { kindPrefs } from '../motion-model';
import { reducedMotion } from '../theme';
import { configure, toTiming } from './play';

let seen: unknown;
let held: ReturnType<typeof settings.effective>;
// Working out schedules is far too slow to repeat for every moving row, so one redraw asks once.
function current(): typeof held {
  if (seen !== settings.get()) {
    seen = settings.get();
    held = settings.effective();
    queueMicrotask(() => { seen = undefined; });
  }
  return held;
}

/** Reduced motion, the accessibility switch and Low stimulation all mean no movement. */
export function useAppMotion(): void {
  configure((kind) => {
    const s = current();
    const p = kindPrefs(s.motion, kind);
    return reducedMotion(s) || !p.on || s.look === 'plain' ? null : toTiming(p, s.motionSpeed || 1);
  });
}
