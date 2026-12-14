/** Every supported platform, in display order. Shared by the page, the search script and the server route. */
export const PLATFORMS = ['twitch', 'github', 'x'] as const;
export type Platform = (typeof PLATFORMS)[number];

interface PlatformInfo {
  label: string;
  short: string; // used in the narrow favorites list
  min: number; // shortest username accepted
  url: (login: string) => string;
}

export const PLATFORM: Record<Platform, PlatformInfo> = {
  twitch: { label: 'Twitch', short: 'TW', min: 4, url: (l) => `https://www.twitch.tv/${l}` },
  github: { label: 'GitHub', short: 'GH', min: 1, url: (l) => `https://github.com/${l}` },
  x: { label: 'X', short: 'X', min: 5, url: (l) => `https://x.com/${l}` },
};

/** Shortest length accepted by every given platform. */
export const minLength = (platforms: readonly Platform[]) => Math.max(1, ...platforms.map((p) => PLATFORM[p].min));

/** Most selective first: when a name must be free everywhere, most are ruled out by the first check. */
export const STRICT_ORDER: readonly Platform[] = ['x', 'github', 'twitch'];

export const isPlatform = (p: unknown): p is Platform => PLATFORMS.includes(p as Platform);
