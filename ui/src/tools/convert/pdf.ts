// Whole-page work on a PDF. It does not edit the words on a page.
import { PDFDocument, degrees } from 'pdf-lib';

export const PAGE_LIMIT = 2000;
export interface PdfInfo { pages: { w: number; h: number; turn: number }[]; title: string; author: string; signed: boolean }
export type PdfState = { state: 'open'; info: PdfInfo } | { state: 'locked' | 'damaged' };
/** A page of the result: which file it comes from, which page there, and how far to turn it. */
export interface PageRef { file: number; page: number; turn: number }

export async function inspectPdf(bytes: Uint8Array): Promise<PdfState> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    const pages = doc.getPages();
    if (!pages.length) return { state: 'damaged' };
    if (pages.length > PAGE_LIMIT) throw new Error('This PDF has more than 2,000 pages.');
    return {
      state: 'open',
      info: {
        pages: pages.map((p) => ({ ...(({ width, height }) => ({ w: width, h: height }))(p.getSize()), turn: p.getRotation().angle })),
        title: doc.getTitle() ?? '', author: doc.getAuthor() ?? '',
        signed: new TextDecoder('latin1').decode(bytes).includes('/ByteRange'),
      },
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/2,000/.test(message)) throw e;
    return { state: /encrypted/i.test(message) ? 'locked' : 'damaged' };
  }
}

/** Builds one new PDF from picked pages, then opens it again and counts them. */
export async function buildPdf(files: Uint8Array[], refs: PageRef[], meta?: { title: string; author: string }): Promise<Uint8Array> {
  if (!refs.length) throw new Error('Keep at least one page.');
  if (refs.length > PAGE_LIMIT) throw new Error('The result would have more than 2,000 pages.');
  const sources = await Promise.all(files.map((f) => PDFDocument.load(f, { updateMetadata: false })));
  const doc = await PDFDocument.create();
  const copies = await Promise.all(sources.map((s, i) => doc.copyPages(s, refs.filter((r) => r.file === i).map((r) => r.page))));
  const next = copies.map(() => 0);
  for (const r of refs) {
    const page = copies[r.file][next[r.file]++];
    page.setRotation(degrees((page.getRotation().angle + r.turn) % 360));
    doc.addPage(page);
  }
  doc.setTitle(meta?.title ?? sources[0].getTitle() ?? '');
  doc.setAuthor(meta?.author ?? sources[0].getAuthor() ?? '');
  const out = await doc.save();
  const again = await PDFDocument.load(out, { updateMetadata: false });
  if (again.getPageCount() !== refs.length) throw new Error('The new PDF did not read back with the right pages, so it was thrown away.');
  return out;
}

/** Splits into files of `every` pages. */
export function splitRefs(count: number, every: number): PageRef[][] {
  const size = Math.max(1, Math.min(count, Math.floor(every) || 1));
  return Array.from({ length: Math.ceil(count / size) }, (_, i) => Array.from({ length: Math.min(size, count - i * size) }, (_, k) => ({ file: 0, page: i * size + k, turn: 0 })));
}
