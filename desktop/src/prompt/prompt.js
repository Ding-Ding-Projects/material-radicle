// Fills the sign-in window for one of three jobs: sign in, create the owner, change password.
(async () => {
  const get = (id) => document.getElementById(id);
  const form = get('form');
  const config = await window.signInPrompt.config();
  if (!config) return;
  const root = document.documentElement;
  const look = config.look ?? {};
  root.dataset.look = look.plain ? 'plain' : 'modern';
  if (look.dark !== undefined) root.dataset.theme = look.dark ? 'dark' : 'light';
  root.dataset.still = String(!!look.still);
  if (look.primary && look.onPrimary) { root.style.setProperty('--primary', look.primary); root.style.setProperty('--on-primary', look.onPrimary); }
  const register = config.mode === 'register';
  const change = config.mode === 'password';
  const titles = { signin: 'Sign in', register: 'Create the owner account', password: 'Change password' };

  document.title = titles[config.mode];
  get('title').textContent = titles[config.mode];
  get('where').textContent = `${config.name} (${config.url})`;
  get('note').textContent = register
    ? 'This host has no owner yet. The first account registered owns it. Use at least 10 characters.'
    : change ? 'Every other browser and app signed in to this host has to sign in again.' : '';
  get('warning').hidden = !config.insecure;
  get('submit').textContent = register ? 'Create account' : change ? 'Change password' : 'Sign in';
  get('password-label').textContent = change ? 'New password' : 'Password';

  const show = (id, on) => {
    get(id).hidden = !on;
    get(id).querySelector('input').disabled = !on;
  };
  show('username-field', !change);
  show('current-field', change);
  show('repeat-field', register || change);
  const stay = !change && config.canStay;
  show('stay-field', stay);
  const password = form.elements.password;
  password.autocomplete = config.mode === 'signin' ? 'current-password' : 'new-password';
  if (config.mode !== 'signin') password.minLength = 10;
  form.querySelector('input:not(:disabled)').focus();

  get('cancel').addEventListener('click', () => window.signInPrompt.cancel());
  addEventListener('keydown', (e) => { if (e.key === 'Escape') window.signInPrompt.cancel(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    if ((register || change) && v.password !== v.repeat) { get('error').textContent = 'The two passwords are not the same.'; return; }
    get('error').textContent = '';
    get('submit').disabled = true;
    const r = await window.signInPrompt.submit(change ? { current: v.current, next: v.password } : { username: v.username, password: v.password, register, ...(stay ? { stay: v.stay === 'on' } : {}) });
    get('submit').disabled = false;
    if (!r.ok) get('error').textContent = r.error;
  });
})();
