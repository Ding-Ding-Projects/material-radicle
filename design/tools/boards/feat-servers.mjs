// The Minecraft suite: servers, the world generator and whitelist approval. One canvas page per category.
import fleet from './feat-servers/fleet.mjs';
import run from './feat-servers/run.mjs';
import settings from './feat-servers/settings.mjs';
import approval from './feat-servers/approval.mjs';
import content from './feat-servers/content.mjs';
import extra from './feat-servers/extra.mjs';
import generator from './feat-servers/generator.mjs';
import { PHONE_ROWS } from './feat-servers/parts.mjs';
import phone from './feat-servers/phone.mjs';

export const pages = [
  ['mc-servers', 'Minecraft: servers'],
  ['mc-run', 'Minecraft: run a server'],
  ['mc-settings', 'Minecraft: settings'],
  ['mc-players', 'Minecraft: players'],
  ['mc-approval', 'Minecraft: whitelist approval'],
  ['mc-worlds', 'Minecraft: worlds and backups'],
  ['mc-generator', 'Minecraft: world generator'],
  ['mc-addons', 'Minecraft: add-ons'],
  ['mc-phone', 'Minecraft: phone, 360px'],
];
export default [...fleet, ...run, ...settings, ...approval, ...content, ...extra, ...generator, ...phone].map((b) => ({ ...b, css: `${b.css ?? ''}${PHONE_ROWS}` }));
