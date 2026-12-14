/**
 * Nickname generator — no AI, no network.
 *
 * Names are built from syllables (onset + vowel + optional coda) drawn from
 * per-"vibe" weighted sound tables, shaped by templates that keep structures
 * varied. A pronounceability filter and a repetition penalty (endings and
 * templates already used this session) keep the output fresh.
 */

export type Vibe = 'mix' | 'doux' | 'percutant' | 'mystique' | 'ludique';

export interface GenOptions {
  lengths: number[]; // allowed lengths, 3..6
  vibe: Vibe;
  start?: string; // forced first letter (a-z)
  twist: boolean;
  lockStart?: string; // forced opening syllable, used for "similar" names
}

export interface Candidate {
  login: string; // lowercase, what platforms see
  display: string; // Capitalised for display
  twist?: string; // label of the twist applied, if any
}

type Table = Record<string, number>;

interface SoundSet {
  onset: Table; // single consonants (also used mid-word)
  cluster: Table; // word-initial clusters
  vowel: Table;
  diph: Table; // two-letter vowels, used sparingly
  coda: Table; // word-final consonants
  medialCoda: Table; // consonant closing a syllable mid-word (must be soft)
  finalVowel: Table; // vowel preferred when the word ends open
}

const SETS: Record<Exclude<Vibe, 'mix'>, SoundSet> = {
  doux: {
    onset: { l: 6, m: 5, n: 5, v: 4, s: 3, f: 2, h: 2, y: 2, j: 1, r: 3, sh: 1, el: 0 },
    cluster: { fl: 2, bl: 1, sl: 1 },
    vowel: { a: 6, e: 4, i: 5, o: 5, u: 1, y: 1 },
    diph: { ia: 2, io: 2, ea: 1, ai: 1 },
    coda: { n: 6, l: 4, r: 2, s: 2, m: 1 },
    medialCoda: { l: 4, n: 4, r: 2, m: 1, s: 1 },
    finalVowel: { a: 5, o: 4, i: 3, e: 2, y: 1, ie: 1 },
  },
  percutant: {
    onset: { k: 6, t: 3, d: 3, b: 3, g: 2, z: 3, r: 3, v: 3, j: 1, x: 1 },
    cluster: { kr: 4, tr: 2, br: 2, dr: 2, gr: 2, st: 1, sk: 1, bl: 1 },
    vowel: { a: 6, o: 5, u: 3, i: 3, e: 2, y: 1 },
    diph: { ai: 1, io: 1 },
    coda: { k: 4, x: 4, r: 3, n: 2, t: 2, z: 2, g: 1, d: 1 },
    medialCoda: { r: 4, n: 3, l: 2, s: 2, k: 1 },
    finalVowel: { o: 5, a: 4, u: 2, i: 2, e: 1 },
  },
  mystique: {
    onset: { v: 5, s: 3, z: 3, n: 3, m: 2, th: 2, sh: 1, l: 3, r: 2, k: 2, y: 1 },
    cluster: { vr: 1, sy: 0, kh: 1 },
    vowel: { a: 4, e: 4, i: 4, y: 3, o: 3, u: 1 },
    diph: { ia: 2, ei: 1 },
    coda: { r: 4, n: 4, th: 1, s: 2, x: 3, l: 2 },
    medialCoda: { r: 3, n: 3, l: 2, s: 2, th: 0 },
    finalVowel: { a: 5, e: 2, i: 2, y: 2, o: 2 },
  },
  ludique: {
    onset: { p: 4, b: 4, m: 3, z: 3, j: 2, w: 2, k: 3, f: 2, n: 2, t: 1 },
    cluster: { pl: 1, bl: 1, fl: 1, fr: 1 },
    vowel: { o: 5, i: 5, u: 3, a: 4, e: 1, y: 2 },
    diph: { oo: 1 },
    coda: { p: 2, b: 1, z: 3, x: 2, k: 2, m: 2, n: 2 },
    medialCoda: { m: 2, n: 2, l: 2, r: 1, s: 1 },
    finalVowel: { o: 5, i: 4, y: 3, a: 2, u: 1 },
  },
};

/**
 * Templates: each slot is
 *   I  = word-initial onset (single or cluster)
 *   C  = mid-word onset (single consonant)
 *   V  = vowel (sometimes a diphthong)
 *   K  = mid-word coda (soft consonant), always followed by C
 *   F  = word-final coda
 *   E  = word-final open vowel
 */
const TEMPLATES: { t: string; w: number }[] = [
  { t: 'I V C E', w: 6 }, // Velo, Kano
  { t: 'I V C V F', w: 6 }, // Kalen, Tobax
  { t: 'I V K C E', w: 5 }, // Kalvo, Merla
  { t: 'V C E', w: 1 }, // Ixa, Ova
  { t: 'V K C E', w: 2 }, // Alto, Elvy
  { t: 'V C V F', w: 1 }, // Avon, Ilex
  { t: 'I V F', w: 4 }, // Kip, Zax, Nyx
  { t: 'I V C V C E', w: 2 }, // Nemora
  { t: 'I V K C V F', w: 1 }, // Kalnor
  { t: 'I V E', w: 1 }, // Kaia (diphthong-ish), Lio
];

/** Allowed "coda + onset" pairs in the middle of a word. */
const JUNCTIONS: Record<string, string> = {
  l: 'vmbktdfnzj',
  r: 'vktdmnlbgzj',
  n: 'dtkgzjv',
  m: 'bp',
  s: 'ktml',
  x: 't',
};

/** Consonants that only sound right at the start of a word (Hana, not Ahan). */
const INITIAL_ONLY = ['h', 'w', 'y'];

const ALL_VIBES = Object.keys(SETS) as Exclude<Vibe, 'mix'>[];

const BANNED = [
  'fuck', 'shit', 'nazi', 'sex', 'porn', 'cum', 'dick', 'cock', 'pute', 'bite',
  'kkk', 'hitl', 'nig', 'fag', 'rape', 'anal', 'puss', 'tit', 'cul', 'con',
  'slut', 'whor', 'jizz', 'piss', 'merd', 'caca', 'pipi', 'zizi', 'isis',
  'kurv', 'cyka', 'suka', 'puta', 'puto', 'negr', 'kys', 'anus', 'coon', 'spic',
  'homo', 'gay', 'jew', 'bitc', 'retar', 'mong', 'ss', 'drug',
];
const BANNED_EXACT = new Set(['ass', 'bra', 'pis', 'pd', 'pede', 'sale', 'kill', 'nazy']);

// ---------------------------------------------------------------------------

function pick(table: Table, rnd: () => number, filter?: (k: string) => boolean): string | undefined {
  let total = 0;
  const entries: [string, number][] = [];
  for (const [k, w] of Object.entries(table)) {
    if (w <= 0 || (filter && !filter(k))) continue;
    entries.push([k, w]);
    total += w;
  }
  if (!entries.length) return undefined;
  let r = rnd() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

const isVowel = (c: string) => 'aeiouy'.includes(c);

/** Collapse digraphs so phonotactic checks count them as one sound. */
const squash = (s: string) => s.replace(/th|sh|ch|ph|kh/g, 'T');

export function isPronounceable(name: string): boolean {
  const s = squash(name);
  if (/[^aeiouy]{3,}/.test(s)) return false; // 3 consonant sounds in a row
  if (/[aeiou]{3,}/.test(s)) return false;
  if (/(.)\1\1/.test(s)) return false;
  if (/^[^aeiouy]{2}/.test(s) && !/^(kr|tr|br|dr|gr|st|sk|bl|fl|sl|pl|fr|vr|T)/.test(name)) return false;
  if (/[^aeiouy]{2}$/.test(s)) return false; // no final clusters
  if (/(uu|ii|yy|aa|ee|ou|uo|ae$|iy|yi|uy)/.test(name)) return false;
  if (/q(?![aiuy])/.test(name)) return false;
  if (/([bcdfgjkpqtvxz])\1/.test(name)) return false; // doubled hard consonant (twist adds its own)
  if ((name.match(/y/g) ?? []).length > 1) return false;
  // Medial consonant pairs must be a smooth junction (Kalvo, Arno, Kanko...).
  for (const m of s.matchAll(/[aeiouy]([^aeiouyT])([^aeiouyT])[aeiouy]/g)) {
    if (!(JUNCTIONS[m[1]] ?? '').includes(m[2])) return false;
  }
  // The same consonant sound twice reads like a stutter (Lelami, Thyth), except
  // for exact two-syllable echoes, which are catchy (Momo, Kiki).
  const cons = s.replace(/[aeiouy]/g, '');
  const echo = name.length === 4 && name.slice(0, 2) === name.slice(2);
  if (!echo && new Set(cons).size !== cons.length) return false;
  return true;
}

export function isClean(name: string): boolean {
  if (BANNED_EXACT.has(name)) return false;
  return !BANNED.some((b) => name.includes(b));
}

// ---------------------------------------------------------------------------

export class Generator {
  private endCounts = new Map<string, number>();
  private templateCounts = new Map<string, number>();
  private seen = new Set<string>();
  private rnd: () => number;

  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
  }

  /** Forget names produced so far (variety memory is kept on purpose). */
  markSeen(logins: Iterable<string>) {
    for (const l of logins) this.seen.add(l);
  }

  reset() {
    this.endCounts.clear();
    this.templateCounts.clear();
    this.seen.clear();
  }

  batch(opts: GenOptions, count: number): Candidate[] {
    const out: Candidate[] = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 400) {
      const c = this.one(opts);
      if (c) out.push(c);
    }
    return out;
  }

  /**
   * Fallback when plain names are nearly all taken: shorter names with one or two doubled letters
   * (Khivy → Khivyy, Daka → Daacka). `length` is the final length.
   */
  doubledBatch(opts: GenOptions, length: number, count: number): Candidate[] {
    const bases = new Generator(this.rnd);
    const lengths = [length - 2, length - 1, length - 1].filter((l) => l >= 3);
    const out: Candidate[] = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 20) {
      const l = lengths[Math.floor(this.rnd() * lengths.length)];
      const base = bases.batch({ ...opts, lengths: [l], twist: false }, 1)[0];
      if (!base) continue;
      let name: string | null = base.login;
      while (name && name.length < length) name = doubleLetter(name, this.rnd);
      if (!name || !isClean(name) || !isClean(undouble(name)) || this.seen.has(name)) continue;
      this.seen.add(name);
      out.push({ login: name, display: name[0].toUpperCase() + name.slice(1), twist: 'lettre doublée' });
    }
    return out;
  }

  private one(opts: GenOptions): Candidate | null {
    const rnd = this.rnd;
    const lengths = opts.lengths.length ? opts.lengths : [4, 5, 6];
    const maxLen = Math.max(...lengths);
    const minLen = Math.min(...lengths);
    const vibe = opts.vibe === 'mix' ? ALL_VIBES[Math.floor(rnd() * ALL_VIBES.length)] : opts.vibe;
    const set = SETS[vibe];

    // Template choice, penalising those used a lot recently.
    const tplTable: Table = {};
    for (const { t, w } of TEMPLATES) tplTable[t] = w / (1 + (this.templateCounts.get(t) ?? 0) * 0.15);
    const tpl = pick(tplTable, rnd)!;
    const slots = tpl.split(' ');

    const start = opts.start?.toLowerCase();
    if (start && isVowel(start) !== (slots[0] === 'V')) return null;
    if (opts.lockStart && slots[0] === 'V' && !isVowel(opts.lockStart[0])) return null;

    let name = '';
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const prev = name.at(-1) ?? '';
      let part: string | undefined;
      switch (slot) {
        case 'I': {
          if (start) {
            const starting = (k: string) => k.startsWith(start);
            part = pick(rnd() < 0.25 ? set.cluster : set.onset, rnd, starting) ??
              pick(set.onset, rnd, starting) ?? pick(set.cluster, rnd, starting) ?? start;
          } else {
            part = rnd() < 0.18 ? pick(set.cluster, rnd) : pick(set.onset, rnd);
          }
          break;
        }
        case 'C':
          part = pick(set.onset, rnd, (k) =>
            (k.length === 1 || ((k === 'th' || k === 'sh') && isVowel(prev))) &&
            !INITIAL_ONLY.includes(k) && !name.includes(k) &&
            (isVowel(prev) || (JUNCTIONS[prev] ?? '').includes(k)));
          break;
        case 'K':
          part = pick(set.medialCoda, rnd);
          break;
        case 'F':
          part = pick(set.coda, rnd, (k) => !name.includes(k));
          break;
        case 'V': {
          const first = i === 0;
          if (first && start) {
            part = start;
          } else {
            const next = slots[i + 1];
            const useDiph = !first && (next === 'C' || next === 'K') && rnd() < 0.1;
            part = useDiph
              ? pick(set.diph, rnd)
              : pick(set.vowel, rnd, (k) => k !== prev && (!first || 'aeio'.includes(k)));
          }
          break;
        }
        case 'E':
          part = isVowel(prev)
            ? undefined
            : pick(set.finalVowel, rnd, (k) => !name.endsWith(k));
          // after a vowel-only syllable "I V E" needs a different second vowel
          if (!part && isVowel(prev)) part = pick(set.finalVowel, rnd, (k) => k[0] !== prev && !(prev === 'i' && k === 'y'));
          break;
      }
      if (!part) return null;
      name += part;
    }

    if (opts.lockStart) {
      const rest = name.replace(/^[^aeiouy]*[aeiouy]+/, '');
      name = opts.lockStart + rest;
      if (name.startsWith(opts.lockStart + opts.lockStart)) return null;
    }

    let twist: string | undefined;
    if (opts.twist && rnd() < 0.25) {
      const t = applyTwist(name, maxLen, rnd);
      if (t) {
        name = t.name;
        twist = t.label;
      }
    }

    if (name.length > maxLen || name.length < minLen || !lengths.includes(name.length)) return null;
    if (start && !name.startsWith(start)) return null;
    if (opts.lockStart && !name.startsWith(opts.lockStart[0])) return null; // a twist must not undo the lock
    if (!twist && !isPronounceable(name)) return null;
    if (twist && !isPronounceable(name.replace(/(.)\1$/, '$1'))) return null;
    if (!isClean(name) || this.seen.has(name)) return null;

    // Variety: reject endings we already produced several times.
    const end = name.slice(-2);
    const used = this.endCounts.get(end) ?? 0;
    if (rnd() > 1 / (1 + used * 0.9)) return null;

    this.endCounts.set(end, used + 1);
    this.templateCounts.set(tpl, (this.templateCounts.get(tpl) ?? 0) + 1);
    this.seen.add(name);
    return { login: name, display: name[0].toUpperCase() + name.slice(1), twist };
  }
}

// ---------------------------------------------------------------------------
// Twists: one small stylistic change, only where the word allows it.

interface TwistRule {
  label: string;
  w: number;
  apply: (n: string, maxLen: number) => string | null;
}

const TWISTS: TwistRule[] = [
  {
    label: 'lettre doublée',
    w: 4,
    apply: (n, max) => (n.length >= 4 && n.length < max && /[yxz]$/.test(n) ? n + n.at(-1) : null),
  },
  {
    label: 'i → y',
    w: 3,
    apply: (n) => {
      const idx = n.indexOf('i', 1);
      return idx > 0 && idx < n.length - 1 ? n.slice(0, idx) + 'y' + n.slice(idx + 1) : null;
    },
  },
  {
    label: 'k → q',
    w: 1,
    apply: (n) => (/^k[aiy]/.test(n) ? 'q' + n.slice(1) : /k$/.test(n) ? n.slice(0, -1) + 'q' : null),
  },
  {
    label: 's → z',
    w: 2,
    apply: (n) => (n.includes('s') && !n.includes('sh') ? n.replace('s', 'z') : null),
  },
  {
    label: 'finale en x',
    w: 2,
    apply: (n) => (/[ks]$/.test(n) ? n.slice(0, -1) + 'x' : /[aeo]$/.test(n) && n.length >= 4 ? null : null),
  },
  {
    label: 'v → w',
    w: 1,
    apply: (n) => (n.startsWith('v') ? 'w' + n.slice(1) : null),
  },
  {
    label: 'finale en y',
    w: 2,
    apply: (n) => (/[^aeiouy]e$/.test(n) || /[^aeiouy]i$/.test(n) ? n.slice(0, -1) + 'y' : null),
  },
];

function applyTwist(name: string, maxLen: number, rnd: () => number): { name: string; label: string } | null {
  const options = TWISTS.map((t) => ({ t, r: t.apply(name, maxLen) })).filter((o) => o.r && o.r !== name);
  if (!options.length) return null;
  const table: Table = {};
  options.forEach((o, i) => (table[i] = o.t.w));
  const chosen = options[Number(pick(table, rnd))];
  return { name: chosen.r!, label: chosen.t.label };
}

const DOUBLES: { w: number; from: RegExp; to: string }[] = [
  { w: 4, from: /^([^aeiouy]+)([aeo])(?=[^aeiouy])/, to: '$1$2$2' }, // Kraaxo
  { w: 4, from: /([^aeiouy])[iy]$/, to: '$1yy' }, // Khivyy
  { w: 3, from: /([aeiouy])k(?=[aeiouy]|$)/, to: '$1ck' }, // Vobock
  { w: 2, from: /([aeiouy])([lnmrtz])(?=[aeiouy])/, to: '$1$2$2' }, // Tiorru
  { w: 2, from: /([^aeiouy])([ao])$/, to: '$1$2$2' }, // Nysloo
  { w: 1, from: /([aeiouy])([xz])$/, to: '$1$2$2' }, // Bipyxx
];

/** Doubles one letter (k becomes ck), always adding exactly one character. */
function doubleLetter(name: string, rnd: () => number): string | null {
  const table: Table = {};
  DOUBLES.forEach((d, i) => {
    if (d.from.test(name)) table[i] = d.w;
  });
  const chosen = pick(table, rnd);
  return chosen === undefined ? null : name.replace(DOUBLES[Number(chosen)].from, DOUBLES[Number(chosen)].to);
}

/** Same sounds without the doubled letters, to filter bad words. */
const undouble = (n: string) => n.replace(/ck/g, 'k').replace(/(.)\1/g, '$1');

/** Variants of an existing name: its twists plus names sharing its opening syllable. */
export function openingSyllable(login: string): string {
  const m = login.match(/^[^aeiouy]*[aeiouy]/);
  return m ? m[0] : login.slice(0, 2);
}

export function twistsOf(login: string, maxLen = 6): Candidate[] {
  const out: Candidate[] = [];
  for (const t of TWISTS) {
    const r = t.apply(login, maxLen);
    if (r && r !== login && r.length <= maxLen && isClean(r)) {
      out.push({ login: r, display: r[0].toUpperCase() + r.slice(1), twist: t.label });
    }
  }
  return out;
}
