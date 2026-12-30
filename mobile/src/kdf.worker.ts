import { derive } from './storage/crypto.ts';
self.onmessage = async (e: MessageEvent<{ password: string; salt: Uint8Array; ops: number; mem: number }>) => {
  const { password, salt, ops, mem } = e.data;
  try { self.postMessage({ key: await derive(password, salt, ops, mem) }); } catch (err) { self.postMessage({ error: String((err as Error)?.message ?? err) }); }
};
