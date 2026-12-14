import { Generator, openingSyllable, twistsOf, type Candidate, type GenOptions, type Vibe } from '../lib/generator';
import { PLATFORM, PLATFORMS, minLength, type Platform } from '../lib/platforms';
import { shortDate, t } from './i18n';

type Status = 'free' | 'taken' | 'invalid' | 'unknown';
type Statuses = Partial<Record<Platform, Status>>;

interface Settings {
  lengths: number[];
  vibe: Vibe;
  start: string;
  twist: boolean;
  platforms: Platform[];
  require: 'any' | 'all';
}

interface Fav extends Candidate {
  status: Statuses;
  savedAt: number;
}

const TARGET_STEP = 24; // free names wanted per run
/** batch: names per API call, parallel: calls in flight, tries: names checked before giving up, doubled: extra tries with doubled letters. */
const SEARCH = { batch: 10, parallel: 2, tries: 320, doubled: 160 };
/** Free everywhere is rare (about 1 name in 100 with 5 letters), so more names are checked. */
const STRICT_SEARCH = { batch: 20, parallel: 4, tries: 600, doubled: 500 };
const MAX_PER_INITIAL = 3; // rare letters (q, w, j) would otherwise fill the strict results

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>('controls');
const grid = $('grid');
const statusBox = $('status');
const statusText = $('status-text');
const barFill = $('bar-fill');
const empty = $('empty');
const more = $('more');
const modeNote = $('mode-note');
const formNote = $('form-note');
const favList = $('fav-list');

// ---------------------------------------------------------------------------
// Persistence

const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`handle-lab:${key}`);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`handle-lab:${key}`, JSON.stringify(value));
    } catch {
      /* storage full or blocked: the app still works without it */
    }
  },
};

/** Browser-side cache of check results, so re-runs don't hit the server again. */
const CACHE_TTL: Record<Status, number> = { free: 30 * 60_000, taken: 24 * 3600_000, invalid: 7 * 86400_000, unknown: 0 };
// v1 held false "free" results from Twitch's cold-profile shell; drop it.
try { localStorage.removeItem('handle-lab:checks:v1'); } catch { /* storage blocked */ }
const checkCache: Record<string, [Status, number]> = store.get('checks:v2', {});
function cacheGet(p: Platform, l: string): Status | undefined {
  const hit = checkCache[`${p}:${l}`];
  if (!hit || Date.now() - hit[1] > CACHE_TTL[hit[0]]) return undefined;
  return hit[0];
}
function cachePut(p: Platform, l: string, s: Status) {
  if (s === 'unknown') return;
  checkCache[`${p}:${l}`] = [s, Date.now()];
}
function cacheSave() {
  const keys = Object.keys(checkCache);
  if (keys.length > 5000) keys.slice(0, keys.length - 4000).forEach((k) => delete checkCache[k]);
  store.set('checks:v2', checkCache);
}

let favs: Fav[] = store.get('favs:v1', []);
const saveFavs = () => store.set('favs:v1', favs);

/** Last search series, newest first. Only used by pages that have a #hist-list. */
interface Series {
  id: number;
  at: number;
  settings: Settings;
  seed?: string;
  items: { c: Candidate; st: Statuses }[];
}
const HISTORY_MAX = 20;
let history: Series[] = store.get('history:v1', []);
let series: Series | null = null;

function commitSeries() {
  if (!series || !series.items.length) return;
  series.at = Date.now();
  history = [series, ...history.filter((h) => h.id !== series!.id)].slice(0, HISTORY_MAX);
  store.set('history:v1', history);
  renderHistory();
}

// ---------------------------------------------------------------------------
// Settings

function readSettings(): Settings {
  const fd = new FormData(form);
  return {
    lengths: fd.getAll('len').map(Number),
    vibe: (fd.get('vibe') as Vibe) ?? 'mix',
    start: String(fd.get('start') ?? '').toLowerCase().replace(/[^a-z]/g, ''),
    twist: fd.get('twist') === 'on',
    platforms: fd.getAll('platform') as Platform[],
    require: (fd.get('require') as 'any' | 'all') ?? 'any',
  };
}

function applySettings(s: Partial<Settings>) {
  if (s.lengths) form.querySelectorAll<HTMLInputElement>('[name=len]').forEach((i) => (i.checked = s.lengths!.includes(+i.value)));
  if (s.vibe) form.querySelectorAll<HTMLInputElement>('[name=vibe]').forEach((i) => (i.checked = i.value === s.vibe));
  if (s.start !== undefined) ($('start') as HTMLInputElement).value = s.start;
  if (s.twist !== undefined) (form.elements.namedItem('twist') as HTMLInputElement).checked = s.twist;
  if (s.platforms) form.querySelectorAll<HTMLInputElement>('[name=platform]').forEach((i) => (i.checked = s.platforms!.includes(i.value as Platform)));
  if (s.require) form.querySelectorAll<HTMLInputElement>('[name=require]').forEach((i) => (i.checked = i.value === s.require));
}

function validate(s: Settings): string {
  if (!s.lengths.length) return t('Choisis au moins une longueur.');
  if (!s.platforms.length) return t('Choisis au moins une plateforme.');
  return '';
}

/** Lengths too short for a selected platform are greyed out; a disabled box keeps its tick and is left out of the form data. */
function refreshLengths(): string {
  const platforms = readSettings().platforms;
  const min = minLength(platforms);
  const boxes = [...form.querySelectorAll<HTMLInputElement>('[name=len]')];
  boxes.forEach((i) => (i.disabled = +i.value < min));
  if (!boxes.some((i) => i.disabled)) return '';
  const strictest = platforms.find((p) => PLATFORM[p].min === min)!;
  return t('{p} exige au moins {n} caractères.', { p: PLATFORM[strictest].label, n: min });
}

function refreshFormHints() {
  const lengthNote = refreshLengths();
  const s = readSettings();
  ($('require-field') as HTMLElement).style.display = s.platforms.length > 1 ? '' : 'none';
  const err = validate(s);
  formNote.textContent = err || lengthNote;
  store.set('settings:v1', s);
}

// ---------------------------------------------------------------------------
// Search run

const gen = new Generator();
let runId = 0;
let lockStart: { syllable: string; seed: string } | null = null;
let shown = new Set<string>();
let state = { found: 0, target: 0, tried: 0, checked: 0 };

function qualifies(st: Statuses, s: Settings): boolean {
  const vals = s.platforms.map((p) => st[p]);
  return isStrict(s) ? vals.every((v) => v === 'free') : vals.some((v) => v === 'free');
}

const isStrict = (s: Settings) => s.require === 'all' && s.platforms.length > 1;

/** strict: names already known as not free somewhere are not checked any further. */
async function checkNames(names: string[], platforms: Platform[], strict = false): Promise<Record<string, Statuses>> {
  const out: Record<string, Statuses> = {};
  const missing = new Set<Platform>();
  const need: string[] = [];
  for (const n of names) {
    out[n] = {};
    let complete = true;
    for (const p of platforms) {
      const c = cacheGet(p, n);
      if (c) out[n][p] = c;
      else {
        complete = false;
        missing.add(p);
      }
    }
    const ruledOut = strict && platforms.some((p) => out[n][p] && out[n][p] !== 'free');
    if (!complete && !ruledOut) need.push(n);
  }
  if (!need.length) return out;

  const res = await fetch('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ names: need, platforms: [...missing], strict }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { results: Record<string, Statuses>; modes: Record<Platform, 'api' | 'page'> };
  for (const p of missing) {
    const answers = need.map((n) => data.results[n]?.[p]).filter(Boolean);
    if (!answers.length) continue; // strict search: nobody left to check there
    if (answers.every((a) => a === 'unknown')) silent.add(p);
    else silent.delete(p);
  }
  showModes(data.modes);
  for (const [n, st] of Object.entries(data.results)) {
    for (const [p, s] of Object.entries(st) as [Platform, Status][]) {
      out[n][p] = s;
      cachePut(p, n, s);
    }
  }
  cacheSave();
  return out;
}

let lastModes: Record<Platform, 'api' | 'page'> | null = null;
/** Platforms that gave no answer for the whole last batch. */
const silent = new Set<Platform>();
function showModes(modes: Record<Platform, 'api' | 'page'>) {
  lastModes = modes;
  const s = readSettings();
  const notes = s.platforms.filter((p) => silent.has(p)).map((p) => t('{p} ne répond pas pour le moment : ses résultats ne sont pas vérifiés.', { p: PLATFORM[p].label }));
  const twitch = s.platforms.includes('twitch') && modes.twitch === 'page';
  const x = s.platforms.includes('x');
  if (twitch || x)
    notes.push(t('Sur {p}, un compte banni ou un nom réservé peut apparaître libre.', { p: twitch && x ? t('Twitch et X') : PLATFORM[x ? 'x' : 'twitch'].label }));
  modeNote.hidden = !notes.length;
  modeNote.textContent = notes.join(' ');
}

let rerun = false;
function showRerun() {
  rerun = true;
  ($('go') as HTMLButtonElement).querySelector('span')!.textContent = t('Relancer');
}

/** The setting most likely to bring more names. */
function advice(s: Settings): string {
  if (!s.lengths.includes(6)) return 'Ajoute la longueur 6 pour en avoir davantage.';
  if (!s.twist) return 'Active le twist pour en avoir davantage.';
  if (isStrict(s)) return 'Choisis « Au moins une » pour en avoir davantage.';
  return 'Change de lettre ou d’ambiance pour en avoir davantage.';
}

async function run(append: boolean) {
  const s = readSettings();
  const err = validate(s);
  if (err) {
    formNote.textContent = err;
    return;
  }
  const id = ++runId;
  if (!append || !series) {
    commitSeries();
    series = { id: Date.now(), at: Date.now(), settings: s, seed: lockStart ? $('lock-name').textContent || undefined : undefined, items: [] };
  }
  if (!append) {
    grid.replaceChildren();
    shown = new Set();
    state = { found: 0, target: 0, tried: 0, checked: 0 };
  }
  state.target = state.found + TARGET_STEP;
  const strict = isStrict(s);
  const plan = strict ? STRICT_SEARCH : SEARCH;
  empty.hidden = true;
  more.hidden = true;
  statusBox.hidden = false;
  statusBox.classList.remove('done');
  showRerun();
  updateStatus();

  const opts: GenOptions = {
    lengths: s.lengths,
    vibe: s.vibe,
    start: s.start || undefined,
    twist: s.twist,
    lockStart: lockStart?.syllable,
  };

  // Variants of a seed name: try its own twists first.
  let queue: Candidate[] =
    lockStart && !append
      ? twistsOf(lockStart.seed, Math.max(...s.lengths)).filter((c) => s.lengths.includes(c.login.length))
      : [];
  gen.markSeen(queue.map((c) => c.login));

  let failure: string[] | null = null;
  const initials = new Map<string, number>();
  const accept = (c: Candidate, st: Statuses) => {
    if (!qualifies(st, s) || state.found >= state.target || shown.has(c.login)) return false;
    const n = initials.get(c.login[0]) ?? 0;
    if (strict && !opts.start && !opts.lockStart && n >= MAX_PER_INITIAL) return false;
    initials.set(c.login[0], n + 1);
    return true;
  };

  /** Checks up to `tries` names from `next`; each worker takes new names as soon as it is done. Returns how many were kept. */
  const search = async (tries: number, next: (count: number) => Candidate[]): Promise<number> => {
    const limit = state.tried + tries;
    const before = state.found;
    let dry = 0;
    const worker = async () => {
      while (id === runId && !failure && dry <= 2 && state.found < state.target && state.tried < limit) {
        const names = next(plan.batch).filter((c) => !shown.has(c.login));
        if (!names.length) {
          dry++;
          continue;
        }
        dry = 0;
        state.tried += names.length;
        try {
          const res = await checkNames(names.map((c) => c.login), s.platforms, strict);
          if (id !== runId) return;
          for (const c of names) {
            state.checked++;
            const st = res[c.login] ?? {};
            if (!accept(c, st)) continue;
            shown.add(c.login);
            state.found++;
            grid.append(card(c, st, s.platforms));
            series?.items.push({ c, st });
          }
          updateStatus();
        } catch (e) {
          failure = ['La vérification ne répond pas. Réessaie dans un instant.'];
          console.error(e);
        }
      }
    };
    await Promise.all(Array.from({ length: plan.parallel }, worker));
    return state.found - before;
  };

  await search(plan.tries, (count) => {
    const first = queue.splice(0, count);
    return [...first, ...gen.batch(opts, count - first.length)];
  });
  // Not enough names: complete the list with doubled letters, one character longer when needed.
  let note: string[] | null = null;
  if (id === runId && !failure && s.twist && state.found < state.target) {
    const length = Math.min(6, Math.max(...s.lengths) + 1);
    const added = await search(plan.doubled, (count) => gen.doubledBatch(opts, length, count));
    if (added && !s.lengths.includes(length))
      note = ['Presque tout est pris à cette longueur : la liste est complétée avec des lettres doublées, donc un caractère de plus.'];
  }

  if (id !== runId) return;
  commitSeries();
  statusBox.classList.add('done');
  if (!failure && !note && state.found < state.target) failure = [state.found ? 'Les pseudos libres se font rares avec ces réglages.' : 'Aucun pseudo libre trouvé avec ces réglages.', advice(s)];
  updateStatus(failure ?? note ?? undefined);
  more.hidden = !!failure && state.found === 0;
  if (!state.found) empty.hidden = false;
}

function stop() {
  runId++;
  commitSeries();
  statusBox.classList.add('done');
  updateStatus(['Recherche arrêtée.']);
  more.hidden = false;
}

let lastMessage: string[] | undefined;
/** `message` holds French source sentences: they are translated here, so a language change can redraw them. */
function updateStatus(message?: string[]) {
  lastMessage = message;
  const pct = state.target ? Math.min(100, (state.found / state.target) * 100) : 0;
  barFill.style.width = `${Math.round(pct)}%`;
  const done = statusBox.classList.contains('done');
  statusText.textContent =
    message !== undefined
      ? message.map((m) => t(m)).join(' ')
      : t(done ? '{n} pseudos libres · {c} vérifiés' : '{c} vérifiés · {n} libres…', { n: state.found, c: state.checked });
  ($('stop') as HTMLButtonElement).hidden = done;
}

// ---------------------------------------------------------------------------
// Rendering

const ICON = {
  star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

function pill(p: Platform, s: Status | undefined, login: string): HTMLElement {
  const status = s ?? 'unknown';
  const title = { free: 'aucun profil trouvé', taken: 'déjà pris', invalid: 'nom non accepté', unknown: 'non vérifié' }[status];
  const { label, url } = PLATFORM[p];
  const a = el('a', `pill ${status}`);
  a.textContent = label;
  a.href = url(login);
  a.target = '_blank';
  a.rel = 'noopener';
  a.title = t('{p} : {s}', { p: label, s: t(title) });
  return a;
}

function isFav(login: string) {
  return favs.some((f) => f.login === login);
}

function card(c: Candidate, st: Statuses, platforms: Platform[]): HTMLElement {
  const root = el('article', 'card');
  root.style.animationDelay = `${(state.found % 10) * 40}ms`;
  const name = el('h3', 'name');
  name.textContent = c.display;
  root.append(name);
  if (c.twist) {
    const tag = el('span', 'twist');
    tag.textContent = 'twist';
    tag.title = c.twist.split(' + ').map((l) => t(l)).join(' + ');
    root.append(tag);
  }
  const pills = el('div', 'pills');
  platforms.forEach((p) => pills.append(pill(p, st[p], c.login)));
  root.append(pills);

  const actions = el('div', 'card-actions');
  const favBtn = el('button', 'icon-btn fav', ICON.star);
  favBtn.type = 'button';
  favBtn.dataset.login = c.login;
  favBtn.setAttribute('aria-pressed', String(isFav(c.login)));
  favBtn.setAttribute('aria-label', t('Ajouter {name} aux favoris', { name: c.display }));
  favBtn.title = t('Favori');
  favBtn.onclick = () => toggleFav(c, st);

  const copyBtn = el('button', 'icon-btn', ICON.copy);
  copyBtn.type = 'button';
  copyBtn.title = t('Copier');
  copyBtn.setAttribute('aria-label', t('Copier {name}', { name: c.display }));
  copyBtn.onclick = () => copy(c.display);

  const simBtn = el('button', 'icon-btn similar', `${ICON.spark}<span>${t('Similaires')}</span>`);
  simBtn.type = 'button';
  simBtn.title = t('Chercher des pseudos qui commencent comme {name}', { name: c.display });
  simBtn.onclick = () => similar(c);

  actions.append(favBtn, copyBtn, simBtn);
  root.append(actions);
  return root;
}

function toggleFav(c: Candidate, st: Statuses) {
  if (isFav(c.login)) favs = favs.filter((f) => f.login !== c.login);
  else favs.unshift({ login: c.login, display: c.display, twist: c.twist, status: { ...st }, savedAt: Date.now() });
  saveFavs();
  renderFavs();
  grid.querySelectorAll<HTMLButtonElement>(`.fav[data-login="${c.login}"]`).forEach((b) => b.setAttribute('aria-pressed', String(isFav(c.login))));
}

function renderFavs() {
  $('fav-count').textContent = String(favs.length);
  $('favs-empty').hidden = favs.length > 0;
  favList.replaceChildren(
    ...favs.map((f) => {
      const li = el('li', 'fav');
      const name = el('span', 'fav-name');
      name.textContent = f.display;
      const dots = el('span', 'dots');
      PLATFORMS.filter((p) => f.status[p]).forEach((p) => {
        const d = el('a', `dot ${f.status[p]}`);
        d.textContent = PLATFORM[p].short;
        d.title = t('{p} : {s}', { p: PLATFORM[p].label, s: t(f.status[p] === 'free' ? 'libre' : f.status[p] === 'taken' ? 'pris' : 'inconnu') });
        dots.append(d);
      });
      const copyBtn = el('button', 'icon-btn', ICON.copy);
      copyBtn.type = 'button';
      copyBtn.setAttribute('aria-label', t('Copier {name}', { name: f.display }));
      copyBtn.onclick = () => copy(f.display);
      const rm = el('button', 'icon-btn', ICON.x);
      rm.type = 'button';
      rm.setAttribute('aria-label', t('Retirer {name} des favoris', { name: f.display }));
      rm.onclick = () => toggleFav(f, f.status);
      li.append(name, dots, copyBtn, rm);
      return li;
    }),
  );
}

async function recheckFavs() {
  if (!favs.length) return;
  toast(t('Vérification des favoris…'));
  try {
    for (let i = 0; i < favs.length; i += 20) {
      const chunk = favs.slice(i, i + 20);
      chunk.forEach((f) => PLATFORMS.forEach((p) => delete checkCache[`${p}:${f.login}`]));
      const res = await checkNames(chunk.map((f) => f.login), [...PLATFORMS]);
      chunk.forEach((f) => (f.status = res[f.login] ?? f.status));
    }
    saveFavs();
    renderFavs();
    toast(t('Favoris à jour'));
  } catch {
    toast(t('La vérification ne répond pas. Réessaie dans un instant.'));
  }
}

function similar(c: Candidate) {
  lockStart = { syllable: openingSyllable(c.login), seed: c.login };
  $('lock').hidden = false;
  $('lock-name').textContent = c.display;
  ($('start') as HTMLInputElement).value = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  run(false);
}

function clearLock() {
  lockStart = null;
  $('lock').hidden = true;
}

let toastTimer = 0;
function toast(msg: string) {
  const box = $('toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => box.classList.remove('show'), 1800);
}

async function copy(text: string, label = t('{name} copié', { name: text })) {
  try {
    await navigator.clipboard.writeText(text);
    toast(label);
  } catch {
    toast(t('Copie impossible dans ce navigateur'));
  }
}

// ---------------------------------------------------------------------------
// History

const VIBE_LABEL: Record<Vibe, string> = { mix: 'Mix', doux: 'Doux', percutant: 'Percutant', mystique: 'Mystique', ludique: 'Ludique' };

function lengthsLabel(ls: number[]): string {
  const l = [...ls].sort((a, b) => a - b);
  const range = l.every((n, i) => i === 0 || n === l[i - 1] + 1);
  return t('{l} lettres', { l: range && l.length > 1 ? `${l[0]}–${l[l.length - 1]}` : l.join(', ') });
}

function ago(time: number): string {
  const min = Math.round((Date.now() - time) / 60_000);
  if (min < 1) return t("à l'instant");
  if (min < 60) return t('il y a {n} min', { n: min });
  if (min < 24 * 60) return t('il y a {n} h', { n: Math.round(min / 60) });
  return shortDate(time);
}

export function renderHistory() {
  const list = document.getElementById('hist-list');
  if (!list) return;
  const emptyNote = document.getElementById('hist-empty');
  if (emptyNote) emptyNote.hidden = history.length > 0;
  list.replaceChildren(
    ...history.map((h) => {
      const li = el('li');
      const b = el('button', 'hist');
      b.type = 'button';
      if (h.id === series?.id) b.setAttribute('aria-current', 'true');
      const title = el('b');
      title.textContent = h.seed ? t('Variantes de {name}', { name: h.seed }) : `${lengthsLabel(h.settings.lengths)} · ${t(VIBE_LABEL[h.settings.vibe])}`;
      const meta = el('span');
      meta.textContent = [h.settings.platforms.map((p) => PLATFORM[p].label).join(' + '), h.settings.start ? t('lettre {l}', { l: h.settings.start.toUpperCase() }) : '', ago(h.at)]
        .filter(Boolean)
        .join(' · ');
      const n = el('i');
      n.textContent = String(h.items.length);
      n.title = t('{n} pseudos libres', { n: h.items.length });
      b.append(title, meta, n);
      b.onclick = () => showSeries(h);
      li.append(b);
      return li;
    }),
  );
}

/** Puts a saved series back in the grid, with its settings, without checking again. */
function showSeries(h: Series) {
  runId++;
  commitSeries();
  series = h;
  clearLock();
  applySettings(h.settings);
  refreshFormHints();
  grid.replaceChildren();
  shown = new Set(h.items.map((i) => i.c.login));
  state = { found: 0, target: 0, tried: 0, checked: 0 };
  for (const { c, st } of h.items) {
    grid.append(card(c, st, h.settings.platforms));
    state.found++;
  }
  state.target = state.found;
  statusBox.hidden = true;
  empty.hidden = true;
  more.hidden = false;
  showRerun();
  renderHistory();
  document.dispatchEvent(new CustomEvent('handle-lab:series-shown'));
}

// ---------------------------------------------------------------------------
// Wiring

applySettings(store.get<Partial<Settings>>('settings:v1', {}));
refreshFormHints();
renderFavs();
renderHistory();

form.addEventListener('change', refreshFormHints);
($('start') as HTMLInputElement).addEventListener('input', (e) => {
  const i = e.target as HTMLInputElement;
  i.value = i.value.replace(/[^a-z]/gi, '').slice(0, 1);
  refreshFormHints();
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  run(false);
});
$('stop').addEventListener('click', stop);
$('more-btn').addEventListener('click', () => run(true));
$('lock-clear').addEventListener('click', clearLock);
$('fav-recheck').addEventListener('click', recheckFavs);
$('fav-copy').addEventListener('click', () => (favs.length ? copy(favs.map((f) => f.display).join('\n'), t('Liste copiée')) : toast(t("Aucun favori pour l'instant"))));

// Language switch: everything written by this script is redrawn, without searching again.
document.addEventListener('handle-lab:lang', () => {
  refreshFormHints();
  if (lastModes) showModes(lastModes);
  if (rerun) showRerun();
  updateStatus(lastMessage);
  if (series && grid.childElementCount) grid.replaceChildren(...series.items.map(({ c, st }) => card(c, st, series!.settings.platforms)));
  renderFavs();
  renderHistory();
});
