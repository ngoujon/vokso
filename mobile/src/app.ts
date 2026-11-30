/* État partagé par tous les écrans : données locales, lecteur, réseau, navigation. */
import { Player } from './lib/player';
import { Store } from './lib/store';
import type { Episode } from './lib/types';

export const store = new Store(window.localStorage);
export const player = new Player(store);

export const network = { online: true };

/** Épisodes déjà reçus pendant la session : une fiche s'ouvre sans attendre le réseau. */
const seen = new Map<string, Episode>();

export function remember(episodes: Episode[]): Episode[] {
  episodes.forEach((ep) => {
    const known = seen.get(ep.id);
    // Une liste sans texte ne doit pas faire oublier le texte déjà reçu.
    seen.set(ep.id, known ? { ...known, ...ep, description: ep.description ?? known.description } : ep);
  });
  return episodes;
}

export function recall(idOrSlug: string): Episode | undefined {
  if (seen.has(idOrSlug)) return seen.get(idOrSlug);
  for (const ep of seen.values()) if (ep.slug === idOrSlug) return ep;
  return undefined;
}

export type Tab = 'ecouter' | 'creer' | 'discotheque' | 'bibliotheque';

/** Navigation, branchée par main.ts au démarrage. */
export const nav = {
  /** Ouvre une page par-dessus les onglets (« episode/{id} », « a-propos »). */
  open: (_route: string): void => undefined,
  tab: (_tab: Tab, _param?: string): void => undefined,
  back: (): void => undefined,
};
