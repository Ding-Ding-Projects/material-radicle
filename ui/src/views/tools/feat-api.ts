// The tools that work through the host: the API client and local models.
import { redraw } from '../../load';
import type { Tool } from './registry';

export const FEAT_API: Tool[] = [
  { id: 'api', icon: 'send', titleKey: 'api.title', host: true, about: ['Build, send and check web requests', '砌請求、寄出去、檢查回覆'], words: 'http rest postman request curl headers collection', load: () => import('./api/view').then((m) => ({ view: (p: string[]) => m.view(p, redraw) })) },
  { id: 'models', icon: 'memory', titleKey: 'models.title', host: true, about: ['Ollama models on the computer that hosts the app', '喺架起程式嗰部電腦用 Ollama 模型'], words: 'ollama llm ai chat model local', load: () => import('./models/view').then((m) => ({ view: (p: string[]) => m.view(p, redraw) })) },
];
