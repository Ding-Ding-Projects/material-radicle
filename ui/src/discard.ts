// Discarding typed text is recorded in history and can be taken back from the message it shows.
import { toast, record } from './ui';
import { t } from './i18n';

export function discardText<T extends Record<string, string>>(fields: T, what: string, redraw: () => void): void {
  if (!Object.values(fields).some((v) => v.trim())) return;
  const kept = { ...fields };
  for (const k of Object.keys(fields) as (keyof T)[]) fields[k] = '' as T[keyof T];
  record('draft', `${what} discarded`);
  redraw();
  toast(t('draft.discarded'), { timeout: 10000, action: t('draft.bringBack'), onAction: () => { Object.assign(fields, kept); record('draft', `${what} brought back`); redraw(); } });
}
