// French is the source language: each French string is the key to its English version.
// The current language is <html lang>; pages without a language switch stay in French.
export type Lang = 'fr' | 'en';
export const LANG_KEY = 'handle-lab:lang';

export const EN: Record<string, string> = {
  // Page
  'Générateur de pseudos · handle.lab': 'Username generator · handle.lab',
  'Des pseudos courts et prononçables, vérifiés sur Twitch, GitHub et X.': 'Short, pronounceable usernames, checked on Twitch, GitHub and X.',
  'Générateur de pseudos': 'Username generator',
  "handle.lab, retour à l'accueil": 'handle.lab, back to home',
  'À propos de handle.lab': 'About handle.lab',
  Historique: 'History',
  Favoris: 'Favorites',
  'Historique et favoris': 'History and favorites',
  Fermer: 'Close',

  // Settings
  Réglages: 'Settings',
  Longueur: 'Length',
  '1re lettre': '1st letter',
  Ambiance: 'Vibe',
  Doux: 'Soft',
  Percutant: 'Punchy',
  Mystique: 'Mystic',
  Ludique: 'Playful',
  'Lettre doublée, q, z, y…': 'Double letter, q, z, y…',
  Plateformes: 'Platforms',
  'Libre sur': 'Available on',
  'Au moins une': 'At least one',
  Toutes: 'All',
  'Variantes de': 'Variants of',
  'Retirer le filtre de variantes': 'Remove the variants filter',
  'Réglages enregistrés': 'Settings saved',
  Réinitialiser: 'Reset',
  '{l} lettres': '{l} letters',
  'lettre {l}': 'letter {l}',

  // Results
  Propositions: 'Suggestions',
  'Quelque chose mijote': 'Something is brewing',
  'Définissez vos critères et lancez une recherche.': 'Set your criteria and start a search.',
  'Aucun pseudo libre.': 'No username available.',
  'Encore des idées': 'More ideas',
  Lancer: 'Generate',
  Relancer: 'Generate again',
  Entrée: 'Enter',
  '{n} libre': '{n} available',
  '{n} libres': '{n} available',
  '{n} pseudo libre': '{n} username available',
  '{n} pseudos libres': '{n} usernames available',
  '{n} pseudos libres · {c} vérifiés': '{n} usernames available · {c} checked',
  '{c} vérifiés · {n} libres…': '{c} checked · {n} available…',

  // Messages
  'Choisis au moins une longueur.': 'Choose at least one length.',
  'Choisis au moins une plateforme.': 'Choose at least one platform.',
  '{p} exige au moins {n} caractères.': '{p} requires at least {n} characters.',
  'Sur {p}, un compte banni ou un nom réservé peut apparaître libre.': 'On {p}, a banned account or a reserved name may appear available.',
  'Twitch et X': 'Twitch and X',
  '{p} ne répond pas pour le moment : ses résultats ne sont pas vérifiés.': '{p} is not responding right now: its results are not verified.',
  "Plus beaucoup d'idées avec ces réglages. Élargis la longueur ou change de lettre.":
    'Running out of ideas with these settings. Allow more lengths or change the letter.',
  'La vérification ne répond pas. Réessaie dans un instant.': 'The check is not responding. Try again in a moment.',
  'Les pseudos libres se font rares avec ces réglages.': 'Available usernames are rare with these settings.',
  'Presque tout est pris à cette longueur : la liste est complétée avec des lettres doublées, donc un caractère de plus.':
    'Almost everything is taken at this length: the list is completed with doubled letters, so one more character.',
  'Aucun pseudo libre trouvé avec ces réglages.': 'No available username found with these settings.',
  'Ajoute la longueur 6 pour en avoir davantage.': 'Add the 6-letter length to get more.',
  'Active le twist pour en avoir davantage.': 'Turn on the twist to get more.',
  'Choisis « Au moins une » pour en avoir davantage.': 'Choose “At least one” to get more.',
  'Change de lettre ou d’ambiance pour en avoir davantage.': 'Change the letter or the vibe to get more.',
  'Recherche arrêtée.': 'Search stopped.',

  // Cards and favorites
  '{p} : {s}': '{p}: {s}',
  'aucun profil trouvé': 'no profile found',
  'déjà pris': 'already taken',
  'nom non accepté': 'name not accepted',
  'non vérifié': 'not checked',
  libre: 'available',
  pris: 'taken',
  inconnu: 'unknown',
  'lettre doublée': 'double letter',
  'finale en x': 'ends in x',
  'finale en y': 'ends in y',
  'Ajouter {name} aux favoris': 'Add {name} to favorites',
  'Retirer {name} des favoris': 'Remove {name} from favorites',
  Favori: 'Favorite',
  Copier: 'Copy',
  'Copier {name}': 'Copy {name}',
  '{name} copié': '{name} copied',
  Similaires: 'Similar',
  'Chercher des pseudos qui commencent comme {name}': 'Find usernames that start like {name}',
  'Vérification des favoris…': 'Checking favorites…',
  'Favoris à jour': 'Favorites up to date',
  'Copie impossible dans ce navigateur': 'Copying is not possible in this browser',
  'Liste copiée': 'List copied',
  "Aucun favori pour l'instant": 'No favorites yet',
  'Revérifier les favoris': 'Check favorites again',
  Revérifier: 'Check again',
  'Copier la liste': 'Copy the list',
  Retirer: 'Remove',
  'Ajouté {when}': 'Added {when}',
  'Touchez l’étoile d’un pseudo pour le garder ici.': 'Tap the star on a username to keep it here.',
  'Touchez l’étoile d’un pseudo pour le garder ici. Vous retrouverez son statut sur chaque plateforme et la date d’ajout.':
    'Tap the star on a username to keep it here, with its status on each platform and the date you added it.',

  // History
  'Tout voir': 'See all',
  'Tout voir ({n})': 'See all ({n})',
  'Vos dernières recherches s’afficheront ici.': 'Your latest searches will appear here.',
  'Vos dernières recherches s’afficheront ici, avec tous leurs pseudos.': 'Your latest searches will appear here, with all their usernames.',
  'Variantes de {name}': 'Variants of {name}',
  Réafficher: 'Show again',
  'Copier les noms': 'Copy the names',
  'Noms copiés': 'Names copied',
  "à l'instant": 'just now',
  'il y a {n} min': '{n} min ago',
  'il y a {n} h': '{n} h ago',

  // Introduction
  'Un générateur de pseudos gratuit': 'A free username generator',
  'handle.lab est un projet à but non lucratif qui aide à trouver une identité virtuelle encore disponible sur les principales plateformes.':
    'handle.lab is a non-profit project that helps you find an online identity still available on the main platforms.',
  'Pour le moment, Twitch, GitHub et X sont proposés. D’autres plateformes arriveront bientôt.':
    'Twitch, GitHub and X are supported for now. More platforms are coming soon.',
  'Trouver un pseudo': 'Find a username',
};

export const lang = (): Lang => (document.documentElement.lang === 'en' ? 'en' : 'fr');

/** Translates a French string into the current language and fills its {placeholders}. */
export function t(fr: string, vars: Record<string, string | number> = {}): string {
  const text = lang() === 'en' ? (EN[fr] ?? fr) : fr;
  return text.replace(/\{(\w+)\}/g, (whole, key) => String(vars[key] ?? whole));
}

export const shortDate = (time: number) =>
  new Date(time).toLocaleDateString(lang() === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short' });
