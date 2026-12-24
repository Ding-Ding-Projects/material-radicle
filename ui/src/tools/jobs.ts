// Every job the worker can do. Heavy packages are imported here, so only the worker loads them.
import { decodeFile, encodeFile } from './files';
import { convert } from './convert/convert';
import { buildPdf, inspectPdf } from './convert/pdf';
import { makeTypes } from './types';
import type { B64Options } from './bytes';

type Report = (done: number) => void;
export const jobs = {
  encodeFile: (data: Uint8Array, o: B64Options, report?: Report) => encodeFile(data, o, report),
  decodeFile: (data: Uint8Array, o: B64Options, report?: Report) => decodeFile(data, o, report),
  convert: (data: Uint8Array, name: string, from: string, to: string) => convert(data, name, from, to),
  inspectPdf: (data: Uint8Array) => inspectPdf(data),
  buildPdf: (files: Uint8Array[], refs: Parameters<typeof buildPdf>[1], meta: Parameters<typeof buildPdf>[2]) => buildPdf(files, refs, meta),
  makeTypes: (req: Parameters<typeof makeTypes>[0]) => makeTypes(req),
};
export type JobName = keyof typeof jobs;
