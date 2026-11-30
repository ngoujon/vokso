/*
 * Lecteur unique de l'app : un seul élément audio, la reprise là où l'écoute
 * s'est arrêtée, et les commandes de l'écran verrouillé (session média
 * native : centre de contrôle iOS, notification de lecture Android).
 */
import { MediaSession } from '@capgo/capacitor-media-session';
import { audioUrl, imageUrl, trackEvent } from './api';
import { localFileUrl } from './native';
import type { Store } from './store';
import { cleanTitle } from './text';
import type { Episode } from './types';

export interface PlayerState {
  episode: Episode | null;
  playing: boolean;
  /** Fichier en cours de chargement (première lecture, réseau lent). */
  loading: boolean;
  time: number;
  duration: number;
  rate: number;
  error: string | null;
}

export const RATES = [1, 1.25, 1.5, 2, 0.75];
export const SKIP_BACK = 15;
export const SKIP_FORWARD = 30;
const SAVE_EVERY_SECONDS = 5;
const ignore = () => undefined;

export class Player {
  private audio = new Audio();
  private listeners = new Set<(state: PlayerState) => void>();
  private counted = new Set<string>();
  private lastSaved = 0;
  private loadId = 0;
  /** Faux tant que le fichier n'est pas chargé : la position lue (0) ne doit pas écraser celle mémorisée. */
  private ready = false;
  state: PlayerState = { episode: null, playing: false, loading: false, time: 0, duration: 0, rate: 1, error: null };

  private store: Store;

  constructor(store: Store) {
    this.store = store;
    const a = this.audio;
    a.preload = 'auto';
    a.addEventListener('play', () => this.set({ playing: true, error: null }));
    // Après une mise en tampon ou un saut, l'écran verrouillé repart de la vraie position.
    a.addEventListener('playing', () => { this.set({ loading: false }); this.syncPosition(); });
    a.addEventListener('seeked', () => this.syncPosition());
    a.addEventListener('waiting', () => this.set({ loading: true }));
    a.addEventListener('pause', () => { this.set({ playing: false }); this.savePosition(); });
    a.addEventListener('durationchange', () => this.set({ duration: isFinite(a.duration) ? a.duration : 0 }));
    a.addEventListener('timeupdate', () => {
      this.set({ time: a.currentTime });
      if (Math.abs(a.currentTime - this.lastSaved) >= SAVE_EVERY_SECONDS) this.savePosition();
    });
    a.addEventListener('ended', () => {
      this.savePosition();
      a.currentTime = 0;
      this.set({ playing: false, time: 0 });
    });
    a.addEventListener('error', () => {
      if (!this.state.episode || !a.getAttribute('src')) return;
      this.set({ playing: false, loading: false, error: 'Lecture impossible. Vérifiez votre connexion.' });
    });

    const handlers: Array<[Parameters<typeof MediaSession.setActionHandler>[0]['action'], (seekTime?: number | null) => void]> = [
      ['play', () => this.play()],
      ['pause', () => this.pause()],
      ['stop', () => this.pause()],
      ['seekbackward', () => this.skip(-SKIP_BACK)],
      ['seekforward', () => this.skip(SKIP_FORWARD)],
      ['seekto', (seekTime) => { if (typeof seekTime === 'number') this.seek(seekTime); }],
    ];
    handlers.forEach(([action, handler]) => {
      MediaSession.setActionHandler({ action }, (details) => handler(details.seekTime)).catch(ignore);
    });
  }

  subscribe(fn: (state: PlayerState) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<PlayerState>): void {
    const before = this.state;
    this.state = { ...before, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
    if (before.playing !== this.state.playing || before.episode !== this.state.episode) {
      MediaSession.setPlaybackState({ playbackState: !this.state.episode ? 'none' : this.state.playing ? 'playing' : 'paused' }).catch(ignore);
    }
    if (before.playing !== this.state.playing || before.duration !== this.state.duration || before.rate !== this.state.rate) this.syncPosition();
  }

  /** Position annoncée à l'écran verrouillé (barre de progression). */
  private syncPosition(): void {
    const { duration, rate } = this.state;
    if (!duration) return;
    MediaSession.setPositionState({ duration, playbackRate: rate, position: Math.min(this.audio.currentTime, duration) }).catch(ignore);
  }

  private savePosition(): void {
    const ep = this.state.episode;
    if (!ep || !this.ready) return;
    this.lastSaved = this.audio.currentTime;
    this.store.setPosition(ep.id, this.audio.currentTime, this.audio.duration);
  }

  isCurrent(ep: Episode): boolean {
    return this.state.episode?.id === ep.id;
  }

  /** Lecture ou pause de l'épisode ; un autre épisode remplace celui en cours. */
  toggle(ep: Episode): void {
    if (this.isCurrent(ep) && this.audio.getAttribute('src')) {
      if (this.audio.paused) this.play(); else this.pause();
      return;
    }
    void this.load(ep, true);
  }

  /** Prépare un épisode sans le lancer (dernier épisode écouté, au démarrage). */
  restore(ep: Episode): void {
    this.set({ episode: ep, time: this.store.position(ep.id) });
  }

  private async load(ep: Episode, autoplay: boolean): Promise<void> {
    const id = ++this.loadId;
    this.savePosition();
    this.ready = false;
    this.audio.pause();
    this.set({ episode: ep, playing: false, loading: true, time: this.store.position(ep.id), duration: 0, error: null });

    const download = this.store.download(ep.id);
    let src = audioUrl(ep.audio_url);
    let cover = imageUrl(ep.image_url);
    if (download) {
      // Fichier supprimé hors de l'app : on se rabat sur le réseau.
      [src, cover] = await Promise.all([localFileUrl(download.audio), localFileUrl(download.cover)]).catch(() => [src, cover]);
      if (id !== this.loadId) return;
    }

    const a = this.audio;
    a.src = src;
    a.playbackRate = this.state.rate;
    const resumeAt = this.store.position(ep.id);
    a.addEventListener('loadedmetadata', () => {
      if (id !== this.loadId) return;
      if (resumeAt > 0) a.currentTime = resumeAt;
      this.lastSaved = resumeAt;
      this.ready = true;
    }, { once: true });
    this.store.addRecent(ep);
    MediaSession.setMetadata({ title: cleanTitle(ep.title), artist: 'Vokso', album: ep.category || 'Podcast', artwork: [{ src: cover, sizes: '512x512' }] }).catch(ignore);
    if (autoplay) this.play();
  }

  play(): void {
    const ep = this.state.episode;
    if (!ep) return;
    if (!this.audio.getAttribute('src')) { void this.load(ep, true); return; }
    // play() rejette sa promesse si une pause l'interrompt : rien à signaler.
    this.audio.play().catch(ignore);
    if (!this.counted.has(ep.id)) {
      this.counted.add(ep.id);
      trackEvent(ep.id, 'play');
    }
  }

  pause(): void {
    this.audio.pause();
  }

  seek(seconds: number): void {
    const max = this.audio.duration || this.state.duration;
    if (!max) return;
    this.audio.currentTime = Math.max(0, Math.min(seconds, max - 0.25));
    this.set({ time: this.audio.currentTime });
    this.syncPosition();
  }

  skip(delta: number): void {
    this.seek(this.audio.currentTime + delta);
  }

  /** Passe à la vitesse suivante et la renvoie. */
  nextRate(): number {
    const rate = RATES[(RATES.indexOf(this.state.rate) + 1) % RATES.length];
    this.audio.playbackRate = rate;
    this.set({ rate });
    return rate;
  }

  /** Arrête tout (données locales effacées). */
  reset(): void {
    this.loadId++;
    this.ready = false;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.set({ episode: null, playing: false, loading: false, time: 0, duration: 0, error: null });
  }
}
