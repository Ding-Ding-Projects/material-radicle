// Which files can be shown as pictures, and how to turn their contents into a safe data address.
const TYPES: Record<string, { mime: string; magic?: string[] }> = {
  png: { mime: 'image/png', magic: ['iVBOR'] }, jpg: { mime: 'image/jpeg', magic: ['/9j/'] }, jpeg: { mime: 'image/jpeg', magic: ['/9j/'] },
  gif: { mime: 'image/gif', magic: ['R0lGOD'] }, webp: { mime: 'image/webp', magic: ['UklGR'] }, bmp: { mime: 'image/bmp', magic: ['Qk'] },
  ico: { mime: 'image/x-icon', magic: ['AAAB'] }, avif: { mime: 'image/avif', magic: ['AAAA'] }, svg: { mime: 'image/svg+xml' },
};

export function isImageName(name: string): boolean {
  return Object.hasOwn(TYPES, name.slice(name.lastIndexOf('.') + 1).toLowerCase());
}

/**
 * A data address for an image file, or null when its contents are not what its name says.
 * The node sends binary files as base64 text; SVG arrives as plain text. Scripts inside an SVG
 * shown by an <img> element never run.
 */
export function imageSource(name: string, content: string, binary: boolean): string | null {
  const type = TYPES[name.slice(name.lastIndexOf('.') + 1).toLowerCase()];
  if (!type || !content) return null;
  if (!type.magic) return binary ? null : `data:${type.mime};charset=utf-8,${encodeURIComponent(content)}`;
  const data = content.replace(/\s+/g, '');
  return /^[A-Za-z0-9+/]+={0,2}$/.test(data) && type.magic.some((m) => data.startsWith(m)) ? `data:${type.mime};base64,${data}` : null;
}
