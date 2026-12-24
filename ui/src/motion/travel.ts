// Which way a change of address goes, so the screen can move the same way. Pure.
export type Way = 'none' | 'open' | 'back' | 'slide' | 'fade';
export interface Move { way: Way; dir: 1 | -1 }

const parts = (hash: string) => hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);

export interface Journey {
  from: string;
  to: string;
  /** Addresses visited, the one being left last. */
  trail: string[];
  /** Tab keys of both ends and the order of the open tabs. */
  fromTab: string;
  toTab: string;
  tabs: string[];
  /** Section links on the page being left, in the order shown. */
  sections: string[];
  /** A row or card inside the page was pressed, or this way has opened something before. */
  row: boolean;
  /** The address being returned to is the one that opened the page being left. */
  reverses: boolean;
}

export function travel(j: Journey): Move {
  const way = (w: Way, dir: number = 1): Move => ({ way: w, dir: dir < 0 ? -1 : 1 });
  if (j.from === j.to) return way('none');
  // Returning between two tabs or two sections that neither opened slides like any other change.
  const siblings = j.sections.includes(j.from) && j.sections.includes(j.to);
  if (j.trail[j.trail.length - 2] === j.to && (j.reverses || (j.fromTab === j.toTab && !siblings))) return way('back', -1);
  if (j.row && parts(j.to).length >= parts(j.from).length) return way('open');
  if (j.fromTab !== j.toTab) return way('slide', j.tabs.indexOf(j.toTab) - j.tabs.indexOf(j.fromTab));
  const deeper = parts(j.to).length - parts(j.from).length;
  const a = j.sections.indexOf(j.from);
  const b = j.sections.indexOf(j.to);
  if (b >= 0 && a >= 0) return way('slide', b - a);
  if (b >= 0) return way('slide', 1);
  if (deeper > 0) return way('open');
  if (deeper < 0) return way('back', -1);
  return way('fade');
}

/** Visiting the address before last is going back, so the trail gets shorter. */
export function step(trail: string[], to: string): string[] {
  if (trail[trail.length - 1] === to) return trail;
  return trail[trail.length - 2] === to ? trail.slice(0, -1) : [...trail, to].slice(-50);
}
