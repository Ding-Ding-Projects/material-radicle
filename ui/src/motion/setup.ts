// Hands the person's motion choices to the movement engine, and reports what really happened.
import { settings } from '../settings';
import { kindPrefs } from '../motion-model';
import { reducedMotion } from '../theme';
import { configure, toTiming } from './play';

/** Reduced motion, the accessibility switch and Low stimulation all mean no movement. */
export function useAppMotion(): void {
  configure((kind) => {
    const s = settings.effective();
    const p = kindPrefs(s.motion, kind);
    return reducedMotion(s) || !p.on || s.look === 'plain' ? null : toTiming(p, s.motionSpeed || 1);
  });
}
