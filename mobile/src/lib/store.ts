/*
 * Données gardées sur l'appareil (aucun compte) : épisodes créés ici,
 * téléchargements, écoutes récentes, position de lecture, génération en cours
 * et dernier catalogue reçu (affiché hors ligne).
 */
import type { Download, Episode, PendingJob } from './types';

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PREFIX = 'vokso.';
const DATA_KEYS = ['created', 'recents', 'downloads', 'positions', 'job'] as const;
const CACHE_KEYS = ['cache.catalog', 'cache.categories'] as const;
export type CacheKey = (typeof CACHE_KEYS)[number];
const MAX_CREATED = 200;
const MAX_RECENTS = 30;
const MAX_POSITIONS = 100;
/** En dessous, on reprend depuis le début ; à la fin, la position est oubliée. */
const MIN_RESUME_SECONDS = 5;

export class Store {
  private listeners = new Set<() => void>();
  private kv: KeyValue;

  constructor(kv: KeyValue) {
    this.kv = kv;
  }

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = this.kv.getItem(PREFIX + key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  }

  private write(key: string, value: unknown, notify = true): void {
    try {
      this.kv.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // Stockage plein ou indisponible : l'app reste utilisable sans mémoire.
    }
    if (notify) this.listeners.forEach((fn) => fn());
  }

  /** Prévenu à chaque changement de la bibliothèque. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private unshift(key: string, ep: Episode, max: number): void {
    const list = this.read<Episode[]>(key, []).filter((e) => e.id !== ep.id);
    list.unshift(ep);
    this.write(key, list.slice(0, max));
  }

  created(): Episode[] { return this.read<Episode[]>('created', []); }
  addCreated(ep: Episode): void { this.unshift('created', ep, MAX_CREATED); }

  recents(): Episode[] { return this.read<Episode[]>('recents', []); }
  addRecent(ep: Episode): void { this.unshift('recents', ep, MAX_RECENTS); }

  downloads(): Download[] { return this.read<Download[]>('downloads', []); }
  download(id: string): Download | undefined { return this.downloads().find((d) => d.episode.id === id); }
  addDownload(download: Download): void {
    this.write('downloads', [download, ...this.downloads().filter((d) => d.episode.id !== download.episode.id)]);
  }
  removeDownload(id: string): void {
    this.write('downloads', this.downloads().filter((d) => d.episode.id !== id));
  }

  /** Position de reprise d'un épisode, en secondes (0 = depuis le début). */
  position(id: string): number {
    return this.read<Record<string, number>>('positions', {})[id] || 0;
  }
  setPosition(id: string, seconds: number, duration: number): void {
    const positions = this.read<Record<string, number>>('positions', {});
    delete positions[id];
    const finished = isFinite(duration) && duration > 0 && seconds >= duration - MIN_RESUME_SECONDS;
    if (seconds >= MIN_RESUME_SECONDS && !finished) positions[id] = Math.floor(seconds);
    const ids = Object.keys(positions);
    ids.slice(0, Math.max(0, ids.length - MAX_POSITIONS)).forEach((old) => delete positions[old]);
    this.write('positions', positions, false);
  }

  pendingJob(): PendingJob | null { return this.read<PendingJob | null>('job', null); }
  setPendingJob(job: PendingJob | null): void {
    if (job) this.write('job', job, false); else this.kv.removeItem(PREFIX + 'job');
  }

  /** Dernier catalogue reçu, réaffiché quand le réseau manque. */
  cached<T>(key: CacheKey): T | null { return this.read<T | null>(key, null); }
  cache(key: CacheKey, value: unknown): void { this.write(key, value, false); }

  /** Efface tout ce que l'app a mémorisé (les fichiers téléchargés sont supprimés par l'appelant). */
  clear(): void {
    [...DATA_KEYS, ...CACHE_KEYS].forEach((key) => this.kv.removeItem(PREFIX + key));
    this.listeners.forEach((fn) => fn());
  }
}
