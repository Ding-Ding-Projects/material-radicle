// The three account forms. Passwords are read from the form when it is sent and are not kept.
import { zh } from '../cantonese';
import { TemplateResult } from 'lit';
import { btn } from '../c';
import { html, say } from '../words';

const MIN = 10;

function field(label: string, name: string, autocomplete: string, type = 'password', minlength?: number): TemplateResult {
  return html`<label class="account-field"><span>${zh(label)}</span>
    <input type=${type} name=${name} autocomplete=${autocomplete} required minlength=${minlength ?? 1} maxlength=${type === 'password' ? 1024 : 64} autocapitalize="off" spellcheck="false"></label>`;
}

function read(e: Event): Record<string, string> {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.target as HTMLFormElement)) as Record<string, string>;
}

/** Sends the form, then empties its fields when the host accepted it. */
async function send(e: Event, action: Promise<boolean>): Promise<void> {
  const form = e.target as HTMLFormElement;
  if (await action) form.reset();
}

export function signInForm(busy: boolean, submit: (name: string, password: string) => Promise<boolean>): TemplateResult {
  return html`<form class="account-form" @submit=${(e: Event) => { const v = read(e); void send(e, submit(v.username, v.password)); }}>
    ${field('Name', 'username', 'username', 'text')}
    ${field('Password', 'password', 'current-password')}
    <div class="row">${btn('Sign in', () => {}, { icon: 'login', important: true, disabled: busy })}</div></form>`;
}

export function ownerForm(busy: boolean, submit: (name: string, password: string) => Promise<boolean>, warn: (message: string) => void): TemplateResult {
  return html`<form class="account-form" @submit=${(e: Event) => { const v = read(e); if (v.password !== v.repeat) return warn('The two passwords are not the same.'); void send(e, submit(v.username, v.password)); }}>
    ${field('Name (letters, digits, dots, dashes, underscores)', 'username', 'username', 'text')}
    ${field(`Password (at least ${MIN} characters)`, 'password', 'new-password', 'password', MIN)}
    ${field('Password again', 'repeat', 'new-password', 'password', MIN)}
    <div class="row">${btn('Create owner account', () => {}, { icon: 'person_add', important: true, disabled: busy })}</div></form>`;
}

export function passwordForm(busy: boolean, submit: (current: string, next: string) => Promise<boolean>, warn: (message: string) => void): TemplateResult {
  return html`<form class="account-form" @submit=${(e: Event) => { const v = read(e); if (v.next !== v.repeat) return warn('The two new passwords are not the same.'); void send(e, submit(v.current, v.next)); }}>
    ${field('Current password', 'current', 'current-password')}
    ${field(say`New password (at least ${MIN} characters)`, 'next', 'new-password', 'password', MIN)}
    ${field('New password again', 'repeat', 'new-password', 'password', MIN)}
    <div class="row">${btn('Change password', () => {}, { kind: 'tonal', icon: 'password', disabled: busy })}</div></form>`;
}
