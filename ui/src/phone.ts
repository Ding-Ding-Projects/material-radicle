// The phone apps show this same app. Before it loads, they say here what a phone adds, what it
// leaves out and how it words things. Everywhere else `phone()` is undefined and nothing changes.
import type { TemplateResult } from 'lit';
import type { Page } from './pages';
import type { Location } from './router';

export interface Phone {
  kind: 'android' | 'ios' | 'web';
  version: string;
  pages: Page[];
  bar: string[];
  /** Pages, tools and settings that only work on a computer. */
  leftOut: { pages: string[]; tools: string[]; settings: string[] };
  copy: Record<string, { en: string; yue: string }>;
  /** "This computer" is the phone in some sentences and the host in others. */
  words(text: string): string;
  /** A page the phone app draws itself. */
  view(l: Location, draw: () => void): TemplateResult | undefined;
  /** Reads a host's address with the camera; null when the person closed it. */
  scan?(): Promise<string | null>;
  /** What stands before the name in the bar at the top. */
  lead(l: Location): TemplateResult;
}
export const phone = (): Phone | undefined => (globalThis as { materialRadicle?: { phone?: Phone } }).materialRadicle?.phone;
export const phoneWords = (text: string): string => phone()?.words(text) ?? text;
