// Full-window celebration after a personal-wording file is applied. Non-blocking, about 3 seconds.
import { sound } from './ui';
import { settings } from './settings';

export function celebrate(name?: string): void {
  sound('tada');
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.textContent = name || 'Personal wording applied';
  document.body.append(el);
  setTimeout(() => el.remove(), settings.effective().reducedMotion === 'on' ? 2000 : 3600);
}
