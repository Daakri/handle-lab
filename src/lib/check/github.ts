import { UA, cached, env, fetchWithTimeout, pool, remember, type Mode, type Status } from './shared';

const VALID = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/;

export function githubMode(): Mode {
  return env('GITHUB_TOKEN') ? 'api' : 'page';
}

/**
 * With GITHUB_TOKEN: one GraphQL call checks the whole batch (users and orgs
 * share one namespace, `repositoryOwner` covers both).
 * Without: HEAD github.com/<login> — 404 means no profile.
 */
export async function checkGithub(logins: string[]): Promise<Record<string, Status>> {
  const result: Record<string, Status> = {};
  const todo: string[] = [];
  for (const l of logins) {
    if (!VALID.test(l)) result[l] = 'invalid';
    else {
      const hit = cached('github', l);
      if (hit) result[l] = hit;
      else todo.push(l);
    }
  }
  if (!todo.length) return result;

  const token = env('GITHUB_TOKEN');
  const fresh = token ? await viaGraphql(todo, token) : await viaPages(todo);
  for (const [l, s] of Object.entries(fresh)) {
    result[l] = s;
    remember('github', l, s);
  }
  return result;
}

async function viaGraphql(logins: string[], token: string): Promise<Record<string, Status>> {
  const out: Record<string, Status> = {};
  const query = `query{${logins.map((l, i) => `u${i}:repositoryOwner(login:"${l}"){login}`).join(' ')}}`;
  try {
    const res = await fetchWithTimeout('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) throw new Error(`GitHub GraphQL ${res.status}`);
    const json = (await res.json()) as { data?: Record<string, { login: string } | null> };
    if (!json.data) throw new Error('GitHub GraphQL: no data');
    logins.forEach((l, i) => (out[l] = json.data![`u${i}`] ? 'taken' : 'free'));
    return out;
  } catch (err) {
    console.warn('[github] GraphQL failed, falling back to pages:', (err as Error).message);
    return viaPages(logins);
  }
}

async function viaPages(logins: string[]): Promise<Record<string, Status>> {
  const out: Record<string, Status> = {};
  await pool(logins, 4, async (l) => {
    try {
      const res = await fetchWithTimeout(`https://github.com/${l}`, {
        method: 'HEAD',
        redirect: 'manual',
        headers: { 'User-Agent': UA },
      });
      out[l] = res.status === 404 ? 'free' : res.status === 200 || (res.status >= 300 && res.status < 400) ? 'taken' : 'unknown';
    } catch {
      out[l] = 'unknown';
    }
  });
  return out;
}
