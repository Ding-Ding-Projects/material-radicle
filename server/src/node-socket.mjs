// The node's control socket: one JSON command per connection, JSON lines back. The shapes are the
// ones in Radicle 1.11 (crates/radicle/src/node/command.rs and events.rs).
import net from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const socketPath = () => process.env.RAD_SOCKET ?? join(process.env.RAD_HOME ?? join(homedir(), '.radicle'), 'node', 'control.sock');

/** Sends one command and resolves with the first line of the answer. */
export function request(command, path = socketPath(), timeout = 5000) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(path);
    let text = '';
    const done = (fn, value) => { socket.destroy(); fn(value); };
    socket.setTimeout(timeout, () => done(reject, new Error('The node did not answer.')));
    socket.on('error', (e) => done(reject, e));
    socket.on('connect', () => socket.write(`${JSON.stringify(command)}\n`));
    const answer = () => {
      try {
        const value = JSON.parse(text.split('\n')[0]);
        if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.error === 'string') done(reject, new Error(value.error));
        else done(resolve, value);
      } catch (e) { done(reject, e); }
    };
    socket.on('data', (d) => { text += d; if (text.includes('\n')) answer(); });
    socket.on('end', () => { if (!text.includes('\n')) answer(); });
  });
}

/** Follows the node's events. Calls `onClose` when the node goes away; returns a stop function. */
export function subscribe(onEvent, onClose, path = socketPath()) {
  const socket = net.createConnection(path);
  let buffer = '';
  socket.on('connect', () => socket.write(`${JSON.stringify({ command: 'subscribe' })}\n`));
  socket.on('data', (d) => {
    buffer += d;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) { try { onEvent(JSON.parse(line)); } catch { /* not an event */ } }
  });
  socket.on('error', () => {});
  socket.on('close', () => onClose?.());
  return () => { onClose = undefined; socket.destroy(); };
}
