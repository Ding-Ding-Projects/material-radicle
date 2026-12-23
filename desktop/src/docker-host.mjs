// "Start a host on this computer": runs the published Material Radicle image in Docker with a
// named volume, waits for its health check and keeps the data when it is stopped or removed.
import { spawn } from 'node:child_process';

export const IMAGE = process.env.MATERIAL_RADICLE_IMAGE || 'ghcr.io/ding-ding-projects/material-radicle:latest';
export const CONTAINER = 'material-radicle-desktop';
export const VOLUME = 'material-radicle-desktop-data';

const HEALTH_LIMIT = 3 * 60_000;

/** Runs docker with an argument list, never a shell, and reports each output line. */
export function docker(args, { onLine, timeoutMs = 60_000 } = {}) {
  return new Promise((done) => {
    let out = '';
    let err = '';
    let child;
    try { child = spawn('docker', args, { windowsHide: true }); }
    catch (error) { done({ ok: false, out: '', err: error.message, missing: true }); return; }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    const collect = (chunk, isError) => {
      if (isError) err = (err + chunk).slice(-4000);
      else out = (out + chunk).slice(-200_000);
      if (onLine) for (const line of String(chunk).split(/\r?\n/)) if (line.trim()) onLine(line.trim());
    };
    child.stdout.on('data', (d) => collect(d, false));
    child.stderr.on('data', (d) => collect(d, true));
    child.on('error', (error) => { clearTimeout(timer); done({ ok: false, out, err: error.message, missing: error.code === 'ENOENT' }); });
    child.on('close', (code) => { clearTimeout(timer); done({ ok: code === 0, out, err: err.trim() || (code === 0 ? '' : `docker ended with code ${code}`) }); });
  });
}

export function runArgs({ port, lan }) {
  const bind = lan ? '' : '127.0.0.1:';
  return ['run', '-d', '--name', CONTAINER, '--restart', 'unless-stopped',
    '-p', `${bind}${port}:8080`,
    // Peers can only dial in when the person shares the host on the network.
    ...(lan ? ['-p', '8776:8776'] : []),
    '-v', `${VOLUME}:/radicle`, '-e', 'RAD_ALIAS=material-radicle', IMAGE];
}

export function createDockerHost({ run = docker, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now } = {}) {
  let busy = false;

  async function status() {
    const base = { image: IMAGE, volume: VOLUME, container: 'none' };
    const server = await run(['version', '--format', '{{.Server.Version}}'], { timeoutMs: 20_000 });
    if (!server.ok) return { ...base, docker: false, why: server.missing ? 'Docker is not installed. Install Docker Desktop, start it, then check again.' : `Docker is installed but not answering. Start Docker Desktop, then check again. ${server.err}`.trim() };
    const inspect = await run(['container', 'inspect', CONTAINER, '--format', '{{json .}}']);
    if (!inspect.ok) return { ...base, docker: true };
    let info;
    try { info = JSON.parse(inspect.out); } catch { return { ...base, docker: false, why: 'Docker gave an answer that could not be read.' }; }
    const binding = info.HostConfig?.PortBindings?.['8080/tcp']?.[0];
    const port = Number(binding?.HostPort) || undefined;
    return {
      ...base,
      docker: true,
      container: info.State?.Running ? 'running' : 'stopped',
      health: info.State?.Health?.Status,
      port,
      lan: Boolean(binding) && binding.HostIp !== '127.0.0.1',
      url: port ? `http://127.0.0.1:${port}` : undefined,
    };
  }

  const logs = async () => {
    const r = await run(['logs', '--tail', '15', CONTAINER]);
    return `${r.out}\n${r.ok ? r.err : ''}`.trim();
  };

  async function waitForHealth(progress) {
    const started = now();
    let last = '';
    while (now() - started < HEALTH_LIMIT) {
      const s = await status();
      if (s.container !== 'running') return { ok: false, error: `The host stopped while starting.\n${await logs()}` };
      if (s.health === 'healthy') return { ok: true, url: s.url };
      const line = `Waiting for the host to answer (${s.health ?? 'starting'}, ${Math.round((now() - started) / 1000)} s)`;
      if (line !== last) progress((last = line));
      await sleep(3000);
    }
    return { ok: false, error: `The host did not become healthy within ${HEALTH_LIMIT / 60_000} minutes. It was left running so you can look.\n${await logs()}` };
  }

  async function start({ port, lan } = {}, progress = () => {}) {
    const before = await status();
    if (!before.docker) return { ok: false, error: before.why };
    if (before.container === 'none') {
      if (!Number.isInteger(port) || port < 1024 || port > 65535) return { ok: false, error: 'Choose a port from 1024 to 65535.' };
      progress(`Downloading ${IMAGE}`);
      const pulled = await run(['pull', IMAGE], { onLine: progress, timeoutMs: 20 * 60_000 });
      if (!pulled.ok) {
        if (!(await run(['image', 'inspect', IMAGE, '--format', '{{.Id}}'])).ok) return { ok: false, error: `The image could not be downloaded: ${pulled.err}` };
        progress('The download failed; using the copy already on this computer.');
      }
      progress('Creating the host');
      const created = await run(runArgs({ port, lan: Boolean(lan) }), { timeoutMs: 120_000 });
      if (!created.ok) {
        // Remove the half-made container only (the volume stays). A name that is already taken
        // belongs to a host made by another window of the app, which must be left running.
        if (!/is already in use/i.test(created.err)) await run(['rm', '-f', CONTAINER]);
        return { ok: false, error: `Docker could not start the host: ${created.err}` };
      }
    } else if (before.container === 'stopped') {
      progress('Starting the host again');
      const started = await run(['start', CONTAINER], { timeoutMs: 120_000 });
      if (!started.ok) return { ok: false, error: `Docker could not start the host: ${started.err}` };
    }
    return waitForHealth(progress);
  }

  const simple = async (args, message) => {
    const r = await run(args, { timeoutMs: 120_000 });
    return r.ok ? { ok: true, message } : { ok: false, error: r.err };
  };

  /** One change at a time, so a second click cannot race the first. */
  const exclusive = (action) => async (...args) => {
    if (busy) return { ok: false, error: 'Docker is still working on the last request.' };
    busy = true;
    try { return await action(...args); } finally { busy = false; }
  };

  return {
    status,
    start: exclusive(start),
    stop: exclusive(() => simple(['stop', CONTAINER], 'Stopped. Your data is kept.')),
    remove: exclusive(() => simple(['rm', '-f', CONTAINER], 'Container removed. Your data is kept.')),
    deleteData: exclusive(async (confirmed) => {
      if (confirmed !== true) return { ok: false, error: 'Deleting was not confirmed. Nothing was deleted.' };
      if ((await status()).container !== 'none') return { ok: false, error: 'Remove the container first.' };
      return simple(['volume', 'rm', VOLUME], 'The data volume was deleted.');
    }),
  };
}
