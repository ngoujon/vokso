<?php

namespace App\Services;

use App\Support\EpisodeText;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Prévient le workflow n8n « Notification Telegram – podcast utilisateur »
 * quand un utilisateur du site termine un épisode (publié, ou gardé hors
 * ligne pour vérification). Les épisodes du workflow automatique et de
 * vokso:seed-podcasts ne passent pas par ici : n8n les signale lui-même.
 *
 * Sans NOTIFY_WEBHOOK_URL, rien n'est envoyé. Un échec est journalisé, jamais
 * propagé : la génération reste valable même si Telegram est injoignable.
 */
class PublicationNotifier
{
    private const TIMEOUT_SECONDS = 5;

    public function notifyJob(string $jobId): void
    {
        if ($this->url() === '') {
            return;
        }

        try {
            $row = DB::table('generation_jobs as j')
                ->join('generations as g', 'g.generation_id', '=', 'j.generation_id')
                ->leftJoin('categorie as c', 'c.idcategorie', '=', 'g.idcategorie')
                ->where('j.job_id', $jobId)
                ->whereNotNull('j.generation_id')
                ->first(['j.input', 'j.source_type', 'j.user_id', 'g.generation_id', 'g.slug', 'g.title', 'g.statut', 'g.duration_minutes', 'g.level', 'c.label as category']);
        } catch (Throwable $e) {
            $this->failed($jobId, $e->getMessage());

            return;
        }

        // Pas d'épisode (génération refusée ou en échec) : rien à signaler.
        if (! $row) {
            return;
        }

        $base = rtrim((string) config('vokso.public_url'), '/');
        $title = EpisodeText::cleanTitle((string) $row->title) ?: 'Épisode Vokso';

        $this->send([
            'evenement' => 'podcast_utilisateur',
            'statut' => $row->statut === 'on' ? 'publie' : 'a_verifier',
            'job_id' => $jobId,
            'id' => $row->generation_id,
            'titre' => $title,
            'categorie' => $row->category,
            'url' => EpisodeText::episodeUrl($base, $row->slug, $row->generation_id, $title),
            'sujet' => $row->input !== null ? mb_substr((string) $row->input, 0, 300) : null,
            'source' => $row->source_type,
            'duree' => $row->duration_minutes !== null ? (int) $row->duration_minutes : null,
            'niveau' => $row->level !== null ? (int) $row->level : null,
            'compte' => $row->user_id !== null ? (int) $row->user_id : null,
        ], $jobId);
    }

    /** Envoie le corps au webhook ; true si n8n l'a accepté. */
    public function send(array $payload, string $context = ''): bool
    {
        $url = $this->url();
        if ($url === '') {
            return false;
        }

        try {
            $response = Http::timeout(self::TIMEOUT_SECONDS)
                ->connectTimeout(self::TIMEOUT_SECONDS)
                ->withHeaders(['X-Vokso-Secret' => (string) config('vokso.notify.webhook_secret')])
                ->acceptJson()
                ->post($url, $payload);

            if ($response->successful()) {
                return true;
            }
            $this->failed($context, 'HTTP '.$response->status());
        } catch (Throwable $e) {
            $this->failed($context, $e->getMessage());
        }

        return false;
    }

    private function url(): string
    {
        return trim((string) config('vokso.notify.webhook_url'));
    }

    private function failed(string $jobId, string $reason): void
    {
        Log::warning('Notification de publication non envoyée', [
            'service' => 'publication_notifier',
            'job_id' => $jobId,
            'reason' => mb_substr($reason, 0, 300),
        ]);
    }
}
