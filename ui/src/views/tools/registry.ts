// Every tool behind the one Tools page. Each group of tools adds its entries from its own file, and
// a tool's code is fetched only when it is first opened.
import { TemplateResult } from 'lit';
import { LOCAL_TOOLS } from './feat-tools';

export interface Tool {
  id: string;
  icon: string;
  titleKey: string;
  about: [string, string];
  words: string;
  load: () => Promise<{ view: (params: string[]) => TemplateResult }>;
}

export const TOOLS: Tool[] = [...LOCAL_TOOLS];
