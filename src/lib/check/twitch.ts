import { UA, cached, env, fetchWithTimeout, pool, remember, type Mode, type Status } from './shared';

// Twitch logins: 4–25 chars, letters, digits, underscore, not starting with _.
const VALID = /^[a-z0-9][a-z0-9_]{3,24}$/;

export function twitchMode(): Mode {
  return env('TWITCH_CLIENT_ID') && env('TWITCH_CLIENT_SECRET') ? 'api' : 'page';
}

/**
 * Preferred: official Helix API with a free app (client credentials),
 * 100 logins per call. Fallback: twitch.tv/<login> always answers 200, but
 * its server-rendered <title> is "<Name> - Twitch" only when the user exists.
 * The fallback also reports banned/suspended accounts as free.
 */
export async function checkTwitch(logins: string[]): Promise<Record<string, Status>> {
  const result: Record<string, Status> = {};
  const todo: string[] = [];
  for (const l of logins) {
    if (!VALID.test(l)) result[l] = 'invalid';
    else {
      const hit = cached('twitch', l);
      if (hit) result[l] = hit;
      else todo.push(l);
    }
  }
  if (!todo.length) return result;

  const fresh = twitchMode() === 'api' ? await viaHelix(todo) : await viaPages(todo);
  for (const [l, s] of Object.entries(fresh)) {
    result[l] = s;
    remember('twitch', l, s);
  }
  return result;
}

let token: { value: string; expires: number } | null = null;

async function appToken(force = false): Promise<string> {
  if (!force && token && token.expires > Date.now() + 60_000) return token.value;
  const body = new URLSearchParams({
    client_id: env('TWITCH_CLIENT_ID')!,
    client_secret: env('TWITCH_CLIENT_SECRET')!,
    grant_type: 'client_credentials',
  });
  const res = await fetchWithTimeout('https://id.twitch.tv/oauth2/token', { method: 'POST', body });
  if (!res.ok) throw new Error(`Twitch token ${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: json.access_token, expires: Date.now() + json.expires_in * 1000 };
  return token.value;
}

async function viaHelix(logins: string[]): Promise<Record<string, Status>> {
  const out: Record<string, Status> = {};
  try {
    for (let i = 0; i < logins.length; i += 100) {
      const chunk = logins.slice(i, i + 100);
      const url = 'https://api.twitch.tv/helix/users?' + chunk.map((l) => `login=${l}`).join('&');
      const call = async (t: string) =>
        fetchWithTimeout(url, { headers: { 'Client-Id': env('TWITCH_CLIENT_ID')!, Authorization: `Bearer ${t}` } });
      let res = await call(await appToken());
      if (res.status === 401) res = await call(await appToken(true));
      if (!res.ok) throw new Error(`Helix ${res.status}`);
      const json = (await res.json()) as { data: { login: string }[] };
      const found = new Set(json.data.map((u) => u.login.toLowerCase()));
      for (const l of chunk) out[l] = found.has(l) ? 'taken' : 'free';
    }
    return out;
  } catch (err) {
    console.warn('[twitch] Helix failed, falling back to pages:', (err as Error).message);
    return viaPages(logins);
  }
}

/**
 * For a profile nobody viewed recently, Twitch first serves an empty shell
 * (title "Twitch", same as a missing user) and the real profile a moment
 * later. So a shell is retried after a delay; only a name that is still a
 * shell after every retry counts as free.
 */
const RETRY_DELAYS = [1500, 3000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pageStatus(login: string): Promise<Status | 'shell'> {
  try {
    const res = await fetchWithTimeout(`https://www.twitch.tv/${login}`, { headers: { 'User-Agent': UA } });
    if (!res.ok) return 'unknown';
    const title = (await res.text()).match(/<title>([^<]*)<\/title>/)?.[1]?.trim();
    return title === 'Twitch' ? 'shell' : title?.endsWith(' - Twitch') ? 'taken' : 'unknown';
  } catch {
    return 'unknown';
  }
}

async function viaPages(logins: string[]): Promise<Record<string, Status>> {
  const out: Record<string, Status> = {};
  let shells = logins;
  for (let attempt = 0; attempt <= RETRY_DELAYS.length && shells.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS[attempt - 1]);
    const next: string[] = [];
    await pool(shells, 3, async (l) => {
      const s = await pageStatus(l);
      if (s === 'shell') next.push(l);
      else out[l] = s;
    });
    shells = next;
  }
  for (const l of shells) out[l] = 'free';
  return out;
}
