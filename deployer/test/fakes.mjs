// A fake Docker engine and fake ssh tools. Every call is recorded with its arguments, and the
// replies look like the real tools' output. Used by the tests and the screen captures.
import { StepError, CancelledError, sleep } from '../src/core/errors.mjs';

export const DIGEST = `ghcr.io/ding-ding-projects/material-radicle@sha256:${'ab12cd34'.repeat(8)}`;

export function fakeDocker({ delay = 0, failPull = false, unhealthy = () => false, engineDown = false, hostname = '192.168.1.20 172.17.0.1', knownHost = true } = {}) {
  const calls = [];
  const containers = new Map();
  const volumes = new Map();
  const seeded = new Map();
  const say = (stdout = '', code = 0, stderr = '') => ({ code, stdout, stderr, lines: `${stdout}\n${stderr}`.split('\n').filter(Boolean) });

  function docker(args) {
    const [verb] = args;
    if (verb === 'version') {
      if (engineDown) return say(args[2].includes('json') ? '{"Client":{"Version":"27.3.1"},"Server":null}' : '', 1, 'error during connect: the docker daemon is not running');
      return say(args[2].includes('json') ? '{"Client":{"Version":"27.3.1"},"Server":{"Version":"27.3.1"}}' : '27.3.1\n');
    }
    if (verb === 'compose') return say('2.29.7\n');
    if (verb === 'ps') return args.includes('-a') ? say([...containers.keys()].join('\n')) : say([...containers.values()].filter((c) => c.status === 'running').map((c) => c.ports.map((p) => `0.0.0.0:${p[0]}->${p[1]}/tcp`).join(', ')).join('\n'));
    if (verb === 'pull') return failPull ? say('', 1, `Error response from daemon: manifest for ${args[1]} not found: manifest unknown`) : say(`latest: Pulling from ding-ding-projects/material-radicle\nDigest: ${DIGEST.split('@')[1]}\nStatus: Downloaded newer image for ${args[1]}\n`);
    if (verb === 'build') return say('[+] Building 182.4s (17/17) FINISHED\n');
    if (verb === 'image') return args[3].includes('RepoDigests') ? say(JSON.stringify([DIGEST])) : say(`sha256:${'f'.repeat(64)}\n`);
    if (verb === 'volume') {
      if (args[1] === 'create') { volumes.set(args.at(-1), args[3].split('=')[1]); return say(`${args.at(-1)}\n`); }
      if (args[1] === 'ls') return say([...volumes.keys()].join('\n'));
      if (args[1] === 'rm') { volumes.delete(args[2]); return say(args[2]); }
      return volumes.has(args.at(-1)) ? say(`${volumes.get(args.at(-1))}\n`) : say('', 1, 'no such volume');
    }
    if (verb === 'run' && args.includes('--rm')) {
      // One-off container that writes the pre-made account into a volume.
      const vol = args[args.indexOf('-v') + 1].split(':')[0];
      if (!volumes.has(vol)) return say('', 125, `no such volume ${vol}`);
      seeded.set(vol, true);
      return say();
    }
    if (verb === 'run') {
      const name = args[args.indexOf('--name') + 1];
      if (containers.has(name)) return say('', 125, `Conflict. The container name "/${name}" is already in use.`);
      const ports = args.flatMap((a, i) => (args[i - 1] === '-p' ? [a.split(':').slice(-2)] : []));
      containers.set(name, { owner: args[args.indexOf('--label') + 1].split('=')[1], image: args.at(-1), status: 'running', ports });
      return say(`${'c0ffee'.repeat(10)}\n`);
    }
    if (verb === 'container') {
      const c = containers.get(args.at(-1));
      if (!c) return say('', 1, `Error: No such container: ${args.at(-1)}`);
      return say(args[3] === '{{.Id}}' ? 'c0ffee\n' : `${c.owner} ${c.status} 0\n`);
    }
    const c = containers.get(args.at(-1)) ?? containers.get(args[1]);
    if (verb === 'exec') return unhealthy(containers.get(args[1])) ? say('', 1) : say();
    if (verb === 'logs') return say('Starting radicle-node on 0.0.0.0:8776\nStarting radicle-httpd on 127.0.0.1:8081\nMaterial Radicle on http://0.0.0.0:8080\n');
    if (!c) return say('', 1, `Error: No such container: ${args.at(-1)}`);
    if (verb === 'stop') c.status = 'exited';
    if (verb === 'start' || verb === 'restart') c.status = 'running';
    if (verb === 'rm') containers.delete(args.at(-1));
    if (verb === 'rename') { containers.set(args[2], containers.get(args[1])); containers.delete(args[1]); }
    return say(args.at(-1));
  }

  // Undoes remoteQuote() the way a POSIX shell would.
  const unquote = (command) => [...command.matchAll(/(?:'(?:[^']*)'|\\'|[^\s'\\])+/g)].map((m) => m[0].replace(/'([^']*)'|\\(')/g, (_a, q, e) => q ?? e));

  function reply(tool, args) {
    if (tool === 'docker') return docker(args);
    if (tool === 'ssh') {
      if (args[0] === '-V') return say('', 0, 'OpenSSH_for_Windows_9.5p1, LibreSSL 3.8.2');
      if (args[0] === '-G') return say(`user admin\nhostname ${args.at(-1).split('@').pop()}\nport 22\n`);
      const command = unquote(args.at(-1));
      if (command[0] === 'hostname') return say(`${hostname}\n`);
      if (command[0] === 'docker') return docker(command.slice(1));
    }
    if (tool === 'ssh-keygen') {
      if (args[0] === '-F') return knownHost ? say('# Host found: line 3\nhost ssh-ed25519 AAAA\n') : say('', 1);
      return say('256 SHA256:Zm9vYmFyZm9vYmFyZm9vYmFyZm9vYmFyZm9vYmFy host (ED25519)\n');
    }
    if (tool === 'ssh-keyscan') return say(`${args.at(-1)} ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExample\n`);
    throw Object.assign(new StepError(`${tool} is not installed or not on PATH.`), { missing: true });
  }

  const run = async (tool, args, opts = {}) => {
    calls.push({ tool, args, inputFile: opts.inputFile, input: opts.input });
    if (opts.signal?.aborted) throw new CancelledError();
    if (delay && /^(pull|build)$/.test(tool === 'ssh' ? args.at(-1).split(' ')[1] : args[0])) await sleep(delay, opts.signal);
    const result = reply(tool, args);
    if (!opts.quiet) for (const line of result.lines) opts.log?.(line);
    if (result.code !== 0 && !opts.allowFail) throw new StepError(`${tool} failed with exit code ${result.code}.`, { command: `${tool} ${args.join(' ')}`, code: result.code, tail: result.lines, recovery: opts.recovery });
    return result;
  };
  return { run, calls, containers, volumes, seeded };
}

// Answers the health address for every address in `reachable`.
export const fakeFetch = (reachable = () => true) => async (url) => {
  if (!reachable(new URL(url))) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  return new Response('{"id":"z6Mk","version":"1.2.0"}', { status: 200 });
};
