// Every tool behind the one Tools page. Each group of tools adds its entries from its own file, and
// a tool's code is fetched only when it is first opened.
import { TemplateResult } from 'lit';
import { LOCAL_TOOLS } from './feat-tools';
import { FEAT_API } from './feat-api';
import { FEAT_MACHINES } from './feat-machines';
import { FEAT_SERVERS } from './feat-servers';
import { phone } from '../../phone';

export interface Tool {
  id: string;
  icon: string;
  titleKey: string;
  about: [string, string];
  words: string;
  /** Works through the host, not only on this device. */
  host?: boolean;
  load: () => Promise<{ view: (params: string[]) => TemplateResult }>;
}

export const TOOLS: Tool[] = [...LOCAL_TOOLS, ...FEAT_API, ...FEAT_MACHINES, ...FEAT_SERVERS].filter((x) => !phone()?.leftOut.tools.includes(x.id));
