import { UA, cached, fetchWithTimeout, pool, remember, type Status } from './shared';

// New X usernames: 5-15 chars, letters, digits, underscore.
const VALID = /^[a-z0-9_]{5,15}$/;

/**
 * Public oEmbed endpoint (docs.x.com/x-for-websites/oembed-api), no key needed:
 * 200 when the profile exists, 404 when it doesn't.
 * Suspended or reserved names have no profile either, so they are reported as free.
 */
export async function checkX(logins: string[]): Promise<Record<string, Status>> {
  const result: Record<string, Status> = {};
  await pool(logins, 4, async (l) => {
    if (!VALID.test(l)) {
      result[l] = 'invalid';
      return;
    }
    result[l] = cached('x', l) ?? (await profileStatus(l));
    remember('x', l, result[l]);
  });
  return result;
}

async function profileStatus(login: string): Promise<Status> {
  try {
    const res = await fetchWithTimeout(`https://publish.x.com/oembed?url=https://x.com/${login}`, { headers: { 'User-Agent': UA } });
    return res.status === 404 ? 'free' : res.status === 200 ? 'taken' : 'unknown';
  } catch {
    return 'unknown';
  }
}
