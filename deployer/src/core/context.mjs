// Builds the ctx object every target function receives.
import { lookup } from 'node:dns/promises';
import { createRun } from './runner.mjs';
import { download } from './download.mjs';
import { canListen, freePort, lanAddresses, checkHealth, waitForHealth } from './net.mjs';
import { masker } from './mask.mjs';
import { newId } from './registry.mjs';

export function createContext(base, { signal, onStep = () => {}, onLog = () => {}, confirm = async () => false, secretValues = [] } = {}) {
  const hide = masker(secretValues);
  const log = (line) => onLog(hide(line));
  const left = new Map();
  const ctx = {
    signal,
    log,
    step: (id, state, detail) => onStep({ id, state, detail: typeof detail === 'string' ? hide(detail) : detail }),
    confirm,
    // Records what a failed or cancelled run leaves behind. Pass null to clear a note.
    left: (key, text) => (text ? left.set(key, text) : left.delete(key)),
    leftBehind: () => [...left.values()],
    // A replacement runner (tests, captures) gets the same cancel signal and log.
    run: base.run ? (tool, args, opts) => base.run(tool, args, { signal, log, ...opts }) : createRun({ signal, log, secrets: secretValues }),
    registry: base.registry,
    ports: { free: (preferred, opts) => freePort(preferred, { probe: base.probe ?? canListen, ...opts }) },
    lan: () => (base.lan ?? lanAddresses)(),
    health: {
      check: (url, opts) => checkHealth(url, { signal, fetchImpl: base.fetch, ...opts }),
      wait: (url, opts) => waitForHealth(url, { signal, fetchImpl: base.fetch, ...base.healthOptions, ...opts }),
    },
    download: (url, opts) => download(url, { signal, folder: base.settings.get().downloads, ...opts }),
    secrets: base.secrets,
    source: base.source,
    get settings() { return base.settings.get(); },
    dataDir: base.dataDir,
    env: base.env ?? process.env,
    platform: base.platform ?? process.platform,
    newId,
    // Looks a host name up, and opens an installed program the user asked to open.
    resolve: base.resolve ?? (async (host) => (await lookup(host, { all: true })).map((a) => a.address)),
    openApp: base.openApp,
  };
  return ctx;
}
