// Java game servers on the computer that hosts the app.
import type { Tool } from './registry';
import { redraw } from '../../load';

export const FEAT_SERVERS: Tool[] = [
  { id: 'servers', icon: 'dns', titleKey: 'tools.servers', host: true, about: ['Make, run and back up Minecraft Java servers on your host', '喺主機開、管同備份 Minecraft Java 版伺服器'], words: 'minecraft game server java console whitelist backup world players properties', load: () => import('./servers').then((m) => ({ view: (p: string[]) => m.view(p, redraw) })) },
];
