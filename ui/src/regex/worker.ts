import { runRegex, RegexJob } from './engine';

self.onmessage = (e: MessageEvent<RegexJob>) => (self as unknown as Worker).postMessage(runRegex(e.data));
