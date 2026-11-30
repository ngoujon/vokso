/*
 * Client de l'API Vokso (https://vokso.fr/api). L'interface de l'app est
 * embarquée : seules les données (catalogue, génération, fichiers audio et
 * images) viennent du serveur.
 */
import type { Category, Episode, GenerationMode, JobStatus } from './types';

declare const __ORIGIN__: string;

/** Site public : base de l'API, des fichiers générés et des liens partagés. */
export const ORIGIN: string = __ORIGIN__;
const TIMEOUT_MS = 20000;
const UPLOAD_TIMEOUT_MS = 90000;

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export const imageUrl = (file: string): string => `${ORIGIN}/static/images/${encodeURIComponent(file)}`;
export const audioUrl = (file: string): string => `${ORIGIN}/static/audios/${encodeURIComponent(file)}`;

const OFFLINE_MESSAGE = 'Connexion impossible. Vérifiez votre réseau puis réessayez.';

async function request<T>(path: string, init: RequestInit = {}, timeout = TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let response: Response;
  try {
    response = await fetch(`${ORIGIN}/api/${path}`, { ...init, signal: controller.signal, credentials: 'omit' });
  } catch {
    throw new ApiError(OFFLINE_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data.error || data.message || 'Une erreur est survenue.', response.status, data.code);
  }
  return data as T;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const playable = (list: Episode[] | undefined): Episode[] => (list || []).filter((ep) => ep.audio_url && ep.image_url);

export async function listing(options: { limit: number; offset?: number; category?: string }): Promise<Episode[]> {
  const query = new URLSearchParams({ limit: String(options.limit), offset: String(options.offset || 0) });
  if (options.category) query.set('category', options.category);
  return playable((await request<{ data: Episode[] }>(`listing?${query}`)).data);
}

export async function search(text: string): Promise<Episode[]> {
  return playable((await request<{ data: Episode[] }>(`search?${new URLSearchParams({ query: text })}`)).data);
}

export async function categories(): Promise<Category[]> {
  return (await request<{ data: Category[] }>('categories')).data || [];
}

/** Un épisode publié, par identifiant ou par slug. */
export async function episode(id: string): Promise<Episode> {
  return (await request<{ data: Episode }>(`episode?${new URLSearchParams({ id })}`)).data;
}

export async function generateFromText(input: string, minutes: number, level: number): Promise<string> {
  return (await request<{ job_id: string }>('generation', json({ input, duration: minutes, level }))).job_id;
}

export async function generateFromAudio(audio: File, minutes: number, level: number): Promise<string> {
  const body = new FormData();
  body.append('audio', audio);
  body.append('duration', String(minutes));
  body.append('level', String(level));
  return (await request<{ job_id: string }>('generation-audio', { method: 'POST', body }, UPLOAD_TIMEOUT_MS)).job_id;
}

export function generationStatus(jobId: string): Promise<JobStatus> {
  return request<JobStatus>(`generation-status?${new URLSearchParams({ id: jobId })}`);
}

/** Épisode tout juste créé, à partir de la réponse de suivi. */
export function episodeFromJob(job: JobStatus, mode: GenerationMode): Episode | null {
  if (!job.generation_id || !job.audio || !job.image) return null;
  return {
    id: job.generation_id,
    slug: job.slug,
    url: job.url,
    title: job.title || (mode === 'audio' ? 'Votre épisode' : ''),
    image_url: job.image,
    audio_url: job.audio,
    level: job.level,
    level_label: job.level_label,
    duration_minutes: job.duration_minutes,
    created_at: new Date().toISOString(),
  };
}

/** Mesure anonyme des écoutes et téléchargements : rien ne relie l'événement à l'appareil. */
export function trackEvent(generationId: string, type: 'play' | 'download_audio'): void {
  request('podcast-event', { ...json({ generation_id: generationId, type }), keepalive: true }).catch(() => undefined);
}

export const REPORT_REASONS: Array<[string, string]> = [
  ['inapproprie', 'Contenu choquant ou inapproprié'],
  ['faux', 'Information fausse ou trompeuse'],
  ['droits', 'Atteinte à des droits (auteur, vie privée)'],
  ['autre', 'Autre'],
];

/** Jeton anti-spam à demander à l'ouverture du formulaire de signalement. */
export async function reportChallenge(): Promise<string> {
  return (await request<{ token: string }>('contact-challenge')).token;
}

export async function report(generationId: string, reason: string, details: string, captchaToken: string): Promise<string> {
  const body = { generation_id: generationId, reason, details, captchaToken };
  return (await request<{ message: string }>('report', json(body))).message;
}
