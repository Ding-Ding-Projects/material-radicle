// Stored choices for the docked workspace and the drawing surface. One field of the settings
// record, so export, import and reset treat it like every other choice.
export interface SavedLayout { name: string; layout: object; at: number }
export interface WorkspacePrefs {
  layout: object | null;
  saved: SavedLayout[];
  start: 'restore' | 'default';
  locked: string[];
  drawDock: 'top' | 'bottom' | 'left';
  drawMinimised: boolean;
  /** Page names beside the icons of the navigation. auto opens them when the window is wide. */
  rail: 'auto' | 'open' | 'closed';
}

export const workspaceDefaults: WorkspacePrefs = { layout: null, saved: [], start: 'restore', locked: [], drawDock: 'bottom', drawMinimised: false, rail: 'auto' };

const obj = (v: unknown): object | null => (v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length < 200_000 ? (v as object) : null);

export function sanitizeWorkspace(raw: unknown): WorkspacePrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const saved = Array.isArray(r.saved) ? r.saved : [];
  return {
    layout: obj(r.layout),
    saved: saved.filter((s: any) => s && typeof s.name === 'string' && s.name.trim() && s.name.length <= 60 && obj(s.layout))
      .map((s: any) => ({ name: s.name, layout: s.layout, at: Number(s.at) || 0 })).slice(0, 20),
    start: r.start === 'default' ? 'default' : 'restore',
    locked: Array.isArray(r.locked) ? r.locked.filter((x): x is string => typeof x === 'string').slice(0, 100) : [],
    drawDock: r.drawDock === 'top' || r.drawDock === 'left' ? r.drawDock : 'bottom',
    drawMinimised: r.drawMinimised === true,
    rail: r.rail === 'open' || r.rail === 'closed' ? r.rail : 'auto',
  };
}
