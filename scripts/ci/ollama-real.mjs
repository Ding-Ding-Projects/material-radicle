// Drives the app's Ollama actions against a real Ollama with a tiny model: status, download with
// progress, a chat answer, unload and remove.
import { createOllama } from '../../server/src/ollama.mjs';
const o = createOllama();
const call = async (op) => { const r = await o.run(op); if (!r.ok) throw new Error(`${op.op}: ${r.error}`); return JSON.parse(r.output || '{}'); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const model = process.argv[2] ?? 'smollm:135m';
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`); if (!ok) process.exitCode = 1; };

let s = await call({ op: 'ollama-status' });
check('Ollama answers', s.running, s.version);
await call({ op: 'ollama-pull', name: model });
let d;
for (let i = 0; i < 600; i++) { d = (await call({ op: 'ollama-downloads' })).find((x) => x.name === model); if (d?.state !== 'running') break; await wait(1000); }
check('the model downloads', d?.state === 'done', `${d?.state} ${d?.error ?? ''} ${d?.total ?? 0} bytes`);
s = await call({ op: 'ollama-status' });
check('the model is listed', s.models.some((m) => m.name.startsWith(model.split(':')[0])));
const { id } = await call({ op: 'ollama-chat', model, messages: [{ role: 'user', content: 'Say hello in one word.' }] });
let c;
for (let i = 0; i < 300; i++) { c = await call({ op: 'ollama-chat-poll', id }); if (c.done) break; await wait(1000); }
check('a chat answer comes back', Boolean(c?.done && c.text.trim() && !c.error), JSON.stringify(c?.text?.slice(0, 60)));
await call({ op: 'ollama-unload', name: model });
await call({ op: 'ollama-delete', name: model });
s = await call({ op: 'ollama-status' });
check('the model is removed', !s.models.some((m) => m.name.startsWith(model.split(':')[0])));
