import type { APIRoute } from 'astro';
import { checkGithub, githubMode } from '../../lib/check/github';
import { checkTwitch, twitchMode } from '../../lib/check/twitch';
import type { Platform, Status } from '../../lib/check/shared';

export const prerender = false;

const MAX_NAMES = 25;
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

/** Tells the UI which method each platform uses (API key present or page fallback). */
export const GET: APIRoute = () => json({ modes: { twitch: twitchMode(), github: githubMode() } });

/**
 * POST { names: string[], platforms: ('twitch'|'github')[] }
 * → { results: { [login]: { twitch?: Status, github?: Status } }, modes }
 */
export const POST: APIRoute = async ({ request }) => {
  let body: { names?: unknown; platforms?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const names = Array.isArray(body.names)
    ? [...new Set(body.names.filter((n): n is string => typeof n === 'string').map((n) => n.toLowerCase().trim()))]
    : [];
  const platforms = (Array.isArray(body.platforms) ? body.platforms : ['twitch', 'github']).filter(
    (p): p is Platform => p === 'twitch' || p === 'github',
  );
  if (!names.length || names.length > MAX_NAMES) return json({ error: `Send 1 to ${MAX_NAMES} names` }, 400);
  if (names.some((n) => !/^[a-z0-9_-]{1,39}$/.test(n))) return json({ error: 'Invalid name' }, 400);

  const [tw, gh] = await Promise.all([
    platforms.includes('twitch') ? checkTwitch(names) : null,
    platforms.includes('github') ? checkGithub(names) : null,
  ]);

  const results: Record<string, Partial<Record<Platform, Status>>> = {};
  for (const n of names) {
    results[n] = {};
    if (tw) results[n].twitch = tw[n];
    if (gh) results[n].github = gh[n];
  }
  return json({ results, modes: { twitch: twitchMode(), github: githubMode() } });
};
