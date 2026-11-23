<?php

namespace App\Console\Commands;

use App\Models\GenerationJob;
use App\Services\Ai\AiProviderFactory;
use App\Services\PodcastGenerator;
use App\Services\PublicationNotifier;
use Illuminate\Console\Command;
use Throwable;

/** Traite un job de génération (lancé en arrière-plan par GenerationController). */
class ProcessGenerationJob extends Command
{
    // --origin : « site » (visiteur ou membre) ou « n8n » (workflow automatique,
    // qui envoie lui-même son message Telegram).
    protected $signature = 'vokso:process-job {jobId} {--origin=site}';

    protected $description = 'Génère le texte, l\'image, l\'audio et la catégorie d\'un podcast en attente';

    public function handle(AiProviderFactory $ai, PublicationNotifier $notifier): int
    {
        $jobId = (string) $this->argument('jobId');

        try {
            (new PodcastGenerator($ai, (string) config('vokso.output_dir')))->process($jobId);
        } catch (Throwable $e) {
            // Erreur imprévue (base indisponible...) : le job ne doit pas
            // rester indéfiniment "en cours" côté front.
            GenerationJob::whereKey($jobId)->update(['status' => 'error', 'error_message' => 'Erreur interne lors de la génération']);
            report($e);

            return self::FAILURE;
        }

        if ($this->option('origin') === 'site') {
            $notifier->notifyJob($jobId);
        }

        return self::SUCCESS;
    }
}
