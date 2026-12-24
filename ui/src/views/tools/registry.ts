// The tools under the one "Tools" page. Each lane adds its own file and one line here; a tool's code
// is loaded only when somebody opens it.
import type { TemplateResult } from 'lit';
import { FEAT_API } from './feat-api';

export interface Tool {
  id: string;
  icon: string;
  titleKey: string;
  load: () => Promise<{ view(params: string[], draw: () => void): TemplateResult }>;
}

export const TOOLS: Tool[] = [...FEAT_API];
