/*
 * Suivi d'une génération : étapes, barre et temps restant. Même calcul que le
 * Studio de la vitrine (site/index.html).
 *
 * Le serveur donne un point de départ (début de l'étape, ou morceaux de voix
 * déjà enregistrés). Depuis ce point, la barre avance chaque seconde vers le
 * début de l'étape suivante, vite puis de plus en plus lentement, à un rythme
 * tiré de la durée attendue : elle ne fige jamais, même si une étape traîne,
 * et ne prétend pas avoir fini avant le serveur.
 */
import type { GenerationMode, JobStatus } from './types';

// Étapes envoyées par l'API, dans l'ordre, avec leur progression de départ
// (voir PodcastGenerator). « lengthen » s'affiche sur la ligne « text ».
export const STEP_ORDER = ['queued', 'transcription', 'check', 'text', 'lengthen', 'review', 'media', 'finalizing', 'done'];
const STEP_START: Record<string, number> = { queued: 0, transcription: 5, check: 8, text: 12, lengthen: 30, review: 42, media: 46, finalizing: 94, done: 100 };

/** Ligne affichée pour une étape de l'API. */
export function stepLine(step: string, mode: GenerationMode): string {
  if (step === 'queued') return mode === 'audio' ? 'transcription' : 'check';
  return step === 'lengthen' ? 'text' : step;
}

/** Plafond d'une étape : juste avant le début de la suivante. */
function stepCeil(step: string): number {
  const idx = STEP_ORDER.indexOf(step);
  const next = STEP_START[STEP_ORDER[Math.min(idx + 1, STEP_ORDER.length - 1)]] || 100;
  return Math.min(next - 1, 97);
}

export function remainingLabel(left: number, over: boolean): string {
  if (over) return "Un peu plus long que d'habitude, on termine…";
  if (left <= 15) return 'Encore quelques secondes';
  if (left < 60) return "Moins d'une minute restante";
  const min = Math.round(left / 60);
  return `Environ ${min}${min > 1 ? ' minutes restantes' : ' minute restante'}`;
}

export interface ProgressView {
  step: string;
  percent: number;
  elapsed: number;
  remaining: string;
  /** Bien au-delà de la durée attendue : on propose d'arrêter le suivi. */
  overdue: boolean;
}

/** Trois fois la durée attendue, et au moins quelques minutes de marge. */
const OVERDUE_FACTOR = 3;
const OVERDUE_MARGIN_SECONDS = 180;

export class GenerationTracker {
  step = 'queued';
  private elapsed = 0;
  private at: number;
  private estimate = 0;
  private readonly fallback: number;
  private base = 0;
  private baseAt = 0;
  private shown = 0;
  readonly mode: GenerationMode;

  /** `now` en millisecondes ; l'estimation provisoire est remplacée dès la première réponse de l'API. */
  constructor(minutes: number, mode: GenerationMode, now = Date.now()) {
    this.mode = mode;
    this.at = now;
    this.fallback = 45 + 16 * minutes + (mode === 'audio' ? 15 : 0);
  }

  private elapsedAt(now: number): number {
    return this.elapsed + (now - this.at) / 1000;
  }

  update(job: Pick<JobStatus, 'step' | 'elapsed' | 'estimate' | 'progress'>, now = Date.now()): void {
    if (STEP_ORDER.indexOf(job.step) > STEP_ORDER.indexOf(this.step)) this.step = job.step;
    if (typeof job.elapsed === 'number') { this.elapsed = job.elapsed; this.at = now; }
    if (job.estimate) this.estimate = job.estimate;
    // Nouveau point de départ quand le serveur annonce mieux (étape suivante,
    // morceau de voix terminé) : la courbe repart de là, sans jamais reculer.
    const ceil = stepCeil(this.step);
    const floor = Math.min(Math.max(STEP_START[this.step] || 0, job.progress || 0), ceil);
    if (floor > this.base) {
      this.base = Math.max(floor, Math.min(this.shown, ceil));
      this.baseAt = this.elapsedAt(now);
    }
  }

  view(now = Date.now()): ProgressView {
    const elapsed = this.elapsedAt(now);
    const estimate = this.estimate || this.fallback;
    const span = stepCeil(this.step) - this.base;
    let percent = this.base;
    if (span > 0) {
      // Courbe t / (t + tau) : environ 75 % du chemin au bout du temps
      // attendu pour ce morceau, puis toujours un peu plus, sans l'atteindre.
      const tau = Math.max(4, estimate * span / 100 / 3);
      const t = Math.max(0, elapsed - this.baseAt);
      percent = this.base + span * t / (t + tau);
    }
    this.shown = Math.max(this.shown, 4, percent);
    return {
      step: this.step,
      percent: this.shown,
      elapsed,
      remaining: remainingLabel(estimate - elapsed, elapsed > estimate * 1.1),
      overdue: elapsed > estimate * OVERDUE_FACTOR + OVERDUE_MARGIN_SECONDS,
    };
  }
}
