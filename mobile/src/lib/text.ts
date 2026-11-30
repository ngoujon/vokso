/*
 * Mise en forme des textes d'un épisode. Mêmes règles que la vitrine
 * (site/assets/site.js) et que l'API (App\Support\EpisodeText).
 */
import type { Episode } from './types';

/** Titre sans balisage Markdown ni espaces superflus. */
export function cleanTitle(title: string | null | undefined): string {
  return (title || '').replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
}

/** Durée « 3:07 » ; chaîne vide si la durée n'est pas connue. */
export function fmt(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

/** « Expert · ≈ 12 min » (la durée demandée n'est qu'une estimation). */
export function formatLabel(ep: Pick<Episode, 'level_label' | 'duration_minutes'>): string {
  return [ep.level_label, ep.duration_minutes ? `≈ ${ep.duration_minutes} min` : ''].filter(Boolean).join(' · ');
}

/** « Science · Expert · ≈ 12 min ». */
export function metaLabel(ep: Episode): string {
  return [ep.category, formatLabel(ep)].filter(Boolean).join(' · ');
}

/**
 * Tirage déterministe par date : tout le monde voit la même sélection dans la
 * journée (site et apps), et elle change chaque jour.
 */
export function dailyPick<T>(list: T[], n: number, date = new Date()): T[] {
  let seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const rand = () => { // mulberry32
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** Texte de l'épisode découpé en paragraphes, sans balisage Markdown. */
export function paragraphs(text: string | null | undefined): string[] {
  return (text || '')
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((p) => p.replace(/^#{1,6}\s*/gm, '').replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** Chemin de la page publique d'un épisode, pour le partage. */
export function episodePath(ep: Pick<Episode, 'id' | 'slug' | 'url'>): string {
  return ep.url || `/podcast/${ep.slug || ep.id}`;
}

/** Extension du fichier d'un message vocal, parmi celles acceptées par l'API. */
export function extensionFor(mimeType: string): string {
  if (/ogg/.test(mimeType)) return 'ogg';
  if (/mp4|m4a|aac/.test(mimeType)) return 'm4a';
  return 'webm';
}

/** Identifiant ou slug d'épisode contenu dans un lien vokso.fr/podcast/…, sinon null. */
export function episodeIdFromLink(link: string): string | null {
  const match = /\/podcast\/([A-Za-z0-9_-]{1,120})(?:[/?#]|$)/.exec(link);
  return match ? match[1] : null;
}

export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso.replace(' ', 'T'));
  return isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
