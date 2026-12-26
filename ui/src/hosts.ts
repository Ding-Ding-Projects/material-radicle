// The desktop app's connections: this computer, saved remote hosts and a Docker host it can start.
// The types match desktop/src/preload.cjs. Demo mode uses the sample backend at the end.
export const DEMO_REFUSAL = 'Demo data is on, so nothing was changed.';

export interface SavedHost {
  id: string;
  name: string;
  url: string;
  /** Plain http to another machine: the password would cross the network unprotected. */
  insecure: boolean;
  signedIn: boolean;
  user?: string;
  /** Setup saved the name and password for this host, encrypted, on this computer. */
  savedSignIn?: boolean;
  requireSignInToRead?: boolean;
}
export interface HostList { active: string; hosts: SavedHost[] }
export interface Outcome { ok: boolean; error?: string; message?: string }
export interface DockerStatus {
  docker: boolean;
  /** Why Docker cannot be used, when it cannot. */
  why?: string;
  container: 'none' | 'running' | 'stopped';
  health?: 'starting' | 'healthy' | 'unhealthy';
  url?: string;
  port?: number;
  lan?: boolean;
  image: string;
  volume: string;
}

export interface Hosts {
  list(): Promise<HostList>;
  add(host: { name: string; url: string }): Promise<Outcome>;
  remove(id: string): Promise<Outcome>;
  edit?(id: string, change: { name?: string; url?: string }): Promise<Outcome>;
  runOn?(id: string, op: Record<string, unknown>): Promise<{ ok: boolean; output: string; error?: string; hostName?: string }>;
  select(id: string): Promise<Outcome>;
  test(id: string): Promise<Outcome>;
  signIn(id: string): Promise<Outcome>;
  signOut(id: string): Promise<Outcome>;
  changePassword(id: string): Promise<Outcome>;
  setRequireSignIn(id: string, on: boolean): Promise<Outcome>;
  copySignIn?(id: string): Promise<Outcome>;
}

export interface DockerHost {
  /** Opens the separate deploy app, or its download page. */
  openDeploy?(): Promise<Outcome>;
  status(): Promise<DockerStatus>;
  start(options: { port: number; lan: boolean }): Promise<Outcome>;
  stop(): Promise<Outcome>;
  remove(): Promise<Outcome>;
  deleteData(): Promise<Outcome>;
  /** Calls back with each progress line; returns a function that stops listening. */
  onProgress(fn: (line: string) => void): () => void;
}

export const LOCAL = 'local';

export function desktopHosts(): Hosts | undefined {
  return (globalThis as any).materialRadicle?.hosts as Hosts | undefined;
}
export function desktopDocker(): DockerHost | undefined {
  const bridge = (globalThis as any).materialRadicle;
  return bridge?.docker ? ({ ...bridge.docker, openDeploy: bridge.deploy?.open } as DockerHost) : undefined;
}

const refused = async (): Promise<Outcome> => ({ ok: false, error: DEMO_REFUSAL });

export const demoHosts: Hosts = {
  list: async () => ({
    active: LOCAL,
    hosts: [
      { id: 'sample-1', name: 'Sample: office server', url: 'https://radicle.example.org', insecure: false, signedIn: true, user: 'sample-owner', requireSignInToRead: false },
      { id: 'sample-2', name: 'Sample: home box', url: 'http://192.0.2.20:8080', insecure: true, signedIn: false },
    ],
  }),
  add: refused, remove: refused, select: refused, signIn: refused, signOut: refused, changePassword: refused, setRequireSignIn: refused,
  test: async () => ({ ok: true, message: 'Sample answer: the host replied and has an owner.' }),
};

export const demoDocker: DockerHost = {
  status: async () => ({ docker: true, container: 'none', image: 'ghcr.io/ding-ding-projects/material-radicle:latest', volume: 'material-radicle-desktop-data' }),
  start: refused, stop: refused, remove: refused, deleteData: refused,
  onProgress: () => () => {},
};
