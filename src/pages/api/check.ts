import type { APIRoute } from 'astro';
import { checkGithub, githubMode } from '../../lib/check/github';
import { checkTwitch, twitchMode } from '../../lib/check/twitch';
import { checkX } from '../../lib/check/x';
import type { Mode, Status } from '../../lib/check/shared';
import { PLATFORMS, STRICT_ORDER, isPlatform, type Platform } from '../../lib/platforms';

export const prerender = false;

const MAX_NAMES = 25;
const CHECK: Record<Platform, (names: string[]) => Promise<Record<string, Status>>> = {
  twitch: checkTwitch,
  github: checkGithub,
  x: checkX,
};
const modes = (): Record<Platform, Mode> => ({ twitch: twitchMode(), github: githubMode(), x: 'page' });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

/** Tells the UI which method each platform uses (API key present or page fallback). */
export const GET: APIRoute = () => json({ modes: modes() });

/**
 * POST { names: string[], platforms: Platform[], strict?: boolean }
 * → { results: { [login]: { [platform]: Status } }, modes }
 * strict: platforms are checked one after the other, and a name that is not free is dropped from the next checks.
 */
export const POST: APIRoute = async ({ request }) => {
  let body: { names?: unknown; platforms?: unknown; strict?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const names = Array.isArray(body.names)
    ? [...new Set(body.names.filter((n): n is string => typeof n === 'string').map((n) => n.toLowerCase().trim()))]
    : [];
  const platforms = Array.isArray(body.platforms) ? [...new Set(body.platforms.filter(isPlatform))] : [...PLATFORMS];
  if (!names.length || names.length > MAX_NAMES) return json({ error: `Send 1 to ${MAX_NAMES} names` }, 400);
  if (names.some((n) => !/^[a-z0-9_-]{1,39}$/.test(n))) return json({ error: 'Invalid name' }, 400);

  const results: Record<string, Partial<Record<Platform, Status>>> = Object.fromEntries(names.map((n) => [n, {}]));
  const check = async (p: Platform, list: string[]) => {
    const statuses = await CHECK[p](list);
    for (const n of list) results[n][p] = statuses[n];
  };
  if (body.strict === true) {
    let left = names;
    for (const p of STRICT_ORDER.filter((s) => platforms.includes(s))) {
      if (!left.length) break;
      await check(p, left);
      left = left.filter((n) => results[n][p] === 'free');
    }
  } else {
    await Promise.all(platforms.map((p) => check(p, names)));
  }
  return json({ results, modes: modes() });
};
