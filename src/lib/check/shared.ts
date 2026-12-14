import type { Platform } from '../platforms';

/** free = no public profile found; invalid = the platform can't accept this name. */
export type Status = 'free' | 'taken' | 'invalid' | 'unknown';
export type Mode = 'api' | 'page';

export const UA = 'Mozilla/5.0 (compatible; handle-lab/0.1; availability check)';

export function env(name: string): string | undefined {
  const v = (import.meta.env?.[name] as string | undefined) ?? process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}

/** In-memory cache, survives between requests while the function stays warm. */
const cache = new Map<string, { status: Status; at: number }>();
const TTL = { free: 30 * 60_000, taken: 12 * 3600_000, invalid: 24 * 3600_000 };

export function cached(platform: Platform, login: string): Status | undefined {
  const hit = cache.get(`${platform}:${login}`);
  if (!hit || hit.status === 'unknown') return undefined;
  if (Date.now() - hit.at > TTL[hit.status]) return undefined;
  return hit.status;
}

export function remember(platform: Platform, login: string, status: Status) {
  if (status === 'unknown') return;
  if (cache.size > 20_000) cache.clear();
  cache.set(`${platform}:${login}`, { status, at: Date.now() });
}

/** Run tasks with at most `limit` in flight. */
export async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 8000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}
