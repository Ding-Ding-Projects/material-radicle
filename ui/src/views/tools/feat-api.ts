import type { Tool } from './registry';

export const FEAT_API: Tool[] = [
  { id: 'api', icon: 'send', titleKey: 'api.title', load: () => import('./api/view') },
  { id: 'models', icon: 'memory', titleKey: 'models.title', load: () => import('./models/view') },
];
