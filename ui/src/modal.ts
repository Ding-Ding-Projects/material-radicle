// One accessible modal: labelled dialog, focus kept inside, Escape and a click outside close it,
// and focus returns to where it was. The page behind is inert while it is open.
import { growFrom, opener, shrinkTo } from './motion/grow';
import { moving } from './motion/list';
import { render, TemplateResult } from 'lit';
import { html } from './words';

export interface Modal { redraw(): void; close(): void }

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), md-filled-button, md-filled-tonal-button, md-outlined-button, md-text-button, md-icon-button, md-outlined-text-field, md-outlined-select, mr-select, md-switch, md-filter-chip';
let openCount = 0;

export function openModal(view: (m: Modal) => TemplateResult, o: { label: string; className?: string; alert?: boolean; onClose?: () => void }): Modal {
  const before = document.activeElement as HTMLElement | null;
  const from = opener();
  const host = document.createElement('div');
  host.className = 'modal-host';
  document.body.append(host);
  const behind = document.getElementById('app') ?? document.querySelector('[data-behind]');
  openCount++;
  behind?.setAttribute('inert', '');
  let open = true;
  const modal: Modal = {
    redraw() {
      if (!open) return;
      moving(host, () => render(html`<div class="scrim" @click=${(e: Event) => e.target === e.currentTarget && modal.close()}>
        <div class=${o.className ?? 'sheet'} role=${o.alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-label=${o.label} tabindex="-1" @keydown=${onKey}>${view(modal)}</div></div>`, host));
    },
    close() {
      if (!open) return;
      open = false;
      shrinkTo(host.querySelector<HTMLElement>('.scrim > div'), 'dialogs', from);
      host.remove();
      if (--openCount === 0) behind?.removeAttribute('inert');
      if (before?.isConnected) before.focus();
      o.onClose?.();
    },
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); modal.close(); return; }
    if (e.key !== 'Tab') return;
    const list = [...host.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!list.length) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); list[list.length - 1].focus(); }
    else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); list[0].focus(); }
  };
  modal.redraw();
  growFrom(host.querySelector<HTMLElement>('.scrim > div'), typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches ? 'sheets' : 'dialogs', from);
  (host.querySelector<HTMLElement>('[autofocus]') ?? host.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]'))?.focus();
  return modal;
}
