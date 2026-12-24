// Server-side sessions and a small rate limiter. Both live in memory: restarting the host signs
// everyone out, which is the safe direction.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_LIFETIME = 7 * 24 * 3600_000;
export const SESSION_IDLE = 24 * 3600_000;
const MAX_SESSIONS = 100;

const digest = (token) => createHash('sha256').update(token).digest('base64');

export function createSessions(now = Date.now) {
  const sessions = new Map();
  let revision = 0; // goes up each time every session is ended
  const expired = (s) => now() - s.created > SESSION_LIFETIME || now() - s.seen > SESSION_IDLE;

  return {
    create(username) {
      for (const [id, s] of sessions) if (expired(s)) sessions.delete(id);
      while (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
      const token = randomBytes(32).toString('base64url');
      const csrf = randomBytes(32).toString('base64url');
      sessions.set(digest(token), { username, csrf, created: now(), seen: now() });
      return { token, csrf, username };
    },
    get(token) {
      if (!token) return null;
      const id = digest(token);
      const s = sessions.get(id);
      if (!s) return null;
      if (expired(s)) { sessions.delete(id); return null; }
      s.seen = now();
      return s;
    },
    end(token) { if (token) sessions.delete(digest(token)); },
    endAll() { revision += 1; sessions.clear(); },
    revision: () => revision,
  };
}

export function sameSecret(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Counts attempts per key inside a time window. Attempts are counted before they run, so a burst
 * of parallel guesses cannot slip through. */
export function createLimiter({ limit, windowMs, now = Date.now }) {
  const entries = new Map();
  return {
    /** Counts one attempt. Returns 0 if allowed, else the seconds to wait. */
    take(key) {
      let entry = entries.get(key);
      if (!entry || now() >= entry.until) {
        if (entries.size > 10_000) for (const [k, e] of entries) if (now() >= e.until) entries.delete(k);
        entry = { count: 0, until: now() + windowMs };
        entries.set(key, entry);
      }
      if (entry.count >= limit) return Math.ceil((entry.until - now()) / 1000);
      entry.count += 1;
      return 0;
    },
    clear(key) { entries.delete(key); },
    /** Ends a wait early by handing out the next window's allowance now. That window is then used
     * up, so over any stretch of time there are never more attempts than waiting would give, and
     * only one window can be owed at a time. Returns false when nothing more can be borrowed. */
    borrow(key) {
      const entry = entries.get(key);
      if (!entry || now() >= entry.until || entry.count < limit) return true;
      if (entry.until - now() > windowMs) return false;
      entry.count = 0;
      entry.until += windowMs;
      return true;
    },
    refund(key) { const e = entries.get(key); if (e && e.count > 0) e.count -= 1; },
  };
}
