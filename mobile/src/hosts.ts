// The phone's hosts: the same code as the desktop app (desktop/src/hosts.mjs), with requests made by
// the phone and sign-in details kept in its key store.
// @ts-ignore plain JavaScript shared with the desktop app
import { createHosts } from '../../desktop/src/hosts.mjs';
import { hostFetch, native } from './native.ts';
import { askSignIn } from './sign-in.ts';

type Account = { username: string; password: string };
const LIST = 'mr.phone.kept-hosts';

/** Kept in memory once read, because hosts.mjs asks without waiting. */
async function createCredentials() {
  const accounts = new Map<string, Account>();
  const ids = (): string[] => { try { return JSON.parse(localStorage.getItem(LIST) ?? '[]'); } catch { return []; } };
  const remember = () => localStorage.setItem(LIST, JSON.stringify([...accounts.keys()]));
  await Promise.all(ids().map(async (id) => {
    try { const { value } = await native.keyLoad({ name: `host.${id}` }); if (value) accounts.set(id, JSON.parse(value)); } catch { /* sign in again */ }
  }));
  return {
    canSave: () => true,
    get: (id: string) => accounts.get(id) ?? null,
    async set(id: string, account: Account) {
      try { await native.keySave({ name: `host.${id}`, value: JSON.stringify(account), guarded: false }); } catch { return false; }
      accounts.set(id, account); remember();
      return true;
    },
    async delete(id: string) {
      if (!accounts.delete(id)) return;
      remember();
      await native.keyRemove({ name: `host.${id}` }).catch(() => {});
    },
  };
}

const NO_HOST = 'Connect this phone to your host first, on the Hosts page.';

export async function phoneHosts() {
  const hosts = await createHosts({ file: 'mr.phone.hosts', fetchImpl: hostFetch, credentials: await createCredentials() });
  const known = async () => hosts.list();
  return {
    hosts: {
      ...hosts,
      // The first host is the one to use; nothing works before one is chosen.
      async add(h: { name: string; url: string }) {
        const r = await hosts.add(h);
        const list = r.ok ? await known() : null;
        if (list?.active === 'local' && list.hosts.length) await hosts.select(list.hosts.at(-1)!.id);
        return r;
      },
      async remove(id: string) {
        const r = await hosts.remove(id);
        const list = await known();
        if (list.active === 'local' && list.hosts.length) await hosts.select(list.hosts[0].id);
        return r;
      },
      api: async (path: string) => (await hosts.api(path)) ?? { status: 0, body: { error: NO_HOST }, url: '' },
      async signIn(id: string) {
        const what = await hosts.prepareSignIn(id);
        return what.ok ? askSignIn(what, (v) => hosts.signIn(id, v)) : what;
      },
      async changePassword(id: string) {
        const what = await hosts.prepareSignIn(id);
        return what.ok ? askSignIn({ ...what, mode: 'password' }, (v) => hosts.changePassword(id, v)) : what;
      },
    },
    bridge: {
      capabilities: async () => (hosts.activeHost() ? hosts.capabilities() : { git: false, rad: false, docker: false, state: 'no-host' }),
      run: async (op: unknown) => (hosts.activeHost() ? hosts.run(op) : { ok: false, output: '', error: NO_HOST }),
    },
    active: () => hosts.activeHost() as { id: string; name: string; url: string } | null,
    cookie: () => hosts.sessionHeaders() as Record<string, string>,
  };
}
export type PhoneHosts = Awaited<ReturnType<typeof phoneHosts>>;
