/** Épisode publié, tel que renvoyé par l'API (/listing, /search, /episode). */
export interface Episode {
  id: string;
  slug?: string | null;
  title: string;
  description?: string | null;
  image_url: string;
  audio_url: string;
  created_at?: string | null;
  category?: string | null;
  level?: number | null;
  level_label?: string | null;
  duration_minutes?: number | null;
  /** Chemin de la page publique (/podcast/{slug}), pour le partage. */
  url?: string | null;
}

export interface Category {
  id: number;
  label: string;
  cover_image?: string | null;
  podcast_count: number | string;
}

export type GenerationMode = 'text' | 'audio';

/** Réponse de /generation-status. */
export interface JobStatus {
  status: 'pending' | 'processing' | 'done' | 'error' | string;
  step: string;
  progress: number;
  elapsed: number | null;
  estimate: number | null;
  error: string | null;
  unavailable: boolean;
  generation_id: string | null;
  slug: string | null;
  url: string | null;
  title: string | null;
  image: string | null;
  audio: string | null;
  duration_minutes: number | null;
  level: number | null;
  level_label: string | null;
}

/** Génération en cours, mémorisée pour reprendre le suivi après une fermeture de l'app. */
export interface PendingJob {
  id: string;
  mode: GenerationMode;
  minutes: number;
}

/** Épisode téléchargé : chemins des fichiers dans le dossier privé de l'app. */
export interface Download {
  episode: Episode;
  audio: string;
  cover: string;
}
