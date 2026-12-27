// What only the desktop app can do with this computer: open a code editor and read a dropped path.
export interface Outcome { ok: boolean; message?: string; older?: boolean }
export interface PathInfo { exists: boolean; path?: string; name?: string; directory?: boolean; workspacePath?: string | null }
export interface Editor { id: string; name: string; program: string }

export interface EditorApi {
  list: () => Promise<{ editors: Editor[]; chosen: string }>;
  choose: (id: string) => Promise<Outcome>;
  add: (args?: string) => Promise<Outcome>;
  open: (target: { path?: string; line?: number }) => Promise<Outcome>;
  openExport: (file: { name: string; text: string }) => Promise<Outcome>;
}
export interface PathApi { of: (file: File) => string; info: (path: string) => Promise<PathInfo>; browse: (kind: 'folder' | 'file') => Promise<PathInfo> }

const desktop = () => (window as unknown as { materialRadicle?: { editor?: EditorApi; paths?: PathApi } }).materialRadicle;
export const editorApi = () => desktop()?.editor;
export const pathApi = () => desktop()?.paths;
