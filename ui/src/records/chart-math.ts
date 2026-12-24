export interface Point { at: number; v: number }
export const WINDOWS: [string, number][] = [['1m', 60_000], ['5m', 300_000], ['1h', 3_600_000], ['all', Infinity]];
export const inWindow = (points: Point[], ms: number, now: number) => points.filter((p) => now - p.at <= ms);

/** A smooth curve through the readings. Control points stay level with their reading, so the
 *  line never goes above or below a value that was not measured. */
export function smoothPath(pts: [number, number][]): string {
  return pts.map(([x, y], i) => {
    if (!i) return `M${x.toFixed(1)},${y.toFixed(1)}`;
    const [px, py] = pts[i - 1];
    const mid = ((px + x) / 2).toFixed(1);
    return `C${mid},${py.toFixed(1)} ${mid},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}
