/*
 * Onglet « Créer » : un sujet écrit ou dicté, la durée et le niveau, puis le
 * suivi de la fabrication de l'épisode (plusieurs minutes, côté serveur).
 *
 * La génération en cours est mémorisée : si l'app est fermée ou mise en
 * arrière-plan, le suivi reprend à la réouverture.
 */
import { nav, player, remember, store } from '../app';
import * as api from '../lib/api';
import { haptic } from '../lib/native';
import { GenerationTracker, STEP_ORDER, stepLine } from '../lib/progress';
import { cleanTitle, extensionFor, fmt, formatLabel } from '../lib/text';
import type { Episode, GenerationMode, JobStatus } from '../lib/types';
import { cover, playButton } from '../ui/components';
import { append, clear, h, icon, iconButton } from '../ui/dom';

const MAX_SUBJECT_LENGTH = 300;
const MAX_RECORDING_MS = 120000;
const POLL_EVERY_MS = 2000;
const MAX_POLL_FAILURES = 3;

const LEVELS: Record<number, [string, string]> = {
  1: ['Survol', "L'essentiel en surface, sans jargon : idéal pour une première approche."],
  2: ['Découverte', 'Pour un public curieux : les notions de base expliquées simplement.'],
  3: ['Approfondi', 'Au-delà des bases : mécanismes, chiffres, nuances et plusieurs angles.'],
  4: ['Avancé', 'Pour un public averti : vocabulaire du domaine, données, débats et recherches récentes.'],
  5: ['Expert', "Pour les spécialistes : état de l'art, détails techniques et questions ouvertes."],
};

const IDEAS = [
  "L'histoire du café", 'Pourquoi le ciel est bleu', 'La photosynthèse', 'Les premiers pas sur la Lune',
  'Comment dorment les dauphins', "L'invention de l'imprimerie", 'Les trous noirs', 'La route de la soie',
  'Pourquoi on rêve', "L'histoire du chocolat", "Les volcans d'Islande", "Le fonctionnement d'Internet",
  'Les pyramides de Gizeh', 'La mémoire humaine', 'Les abeilles et la pollinisation', 'La naissance du jazz',
  "L'histoire des Jeux olympiques", 'Les aurores boréales', 'Comment naissent les étoiles', 'Le microbiote intestinal',
  'Les grandes migrations des oiseaux', "L'histoire du vélo", 'La tectonique des plaques', 'Les débuts du cinéma',
  'Pourquoi la mer est salée', 'Les secrets des pieuvres', "L'intelligence artificielle", 'La Révolution française',
];

const STEPS: Array<[string, string, string]> = [
  ['transcription', 'Écoute de votre message', 'Votre message vocal est retranscrit en texte.'],
  ['check', 'Vérification du sujet', "On s'assure que le sujet peut être traité."],
  ['text', 'Recherche et écriture', "L'IA se documente sur le web et rédige le récit. C'est l'étape la plus longue."],
  ['review', 'Relecture', "Le texte est relu par nos protections avant d'être enregistré."],
  ['media', 'Pochette et enregistrement de la voix', 'La voix enregistre le récit pendant que la pochette est dessinée.'],
  ['finalizing', 'Mise en ligne', "L'épisode rejoint la discothèque."],
];
const LENGTHEN_NOTE = 'Le récit est un peu court pour la durée choisie : il est complété.';

function range(id: string, min: number, max: number, value: number, label: string): HTMLInputElement {
  return h('input', { type: 'range', id, class: 'seek', min, max, step: 1, value, 'aria-label': label });
}

export function createStudio(): { el: HTMLElement; show(): void } {
  // ---- Formulaire -------------------------------------------------------------
  const subject = h('textarea', {
    class: 'field subject', rows: 3, maxlength: MAX_SUBJECT_LENGTH, placeholder: 'Écrivez un sujet, ou dictez-le au micro',
    'aria-label': 'Sujet de votre épisode', enterkeyhint: 'done',
  });
  const recButton = h('button', { type: 'button', class: 'rec-btn', 'aria-label': 'Dicter le sujet au micro' }, icon('mic', 'i-mic'), icon('stop', 'i-stop'));
  const recStatus = h('span', { class: 'rec-status', role: 'status' });
  const recAudio = h('audio', { preload: 'metadata' });
  const recPlay = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Écouter le message' }, icon('play', 'i-play'), icon('pause', 'i-pause'));
  const recBar = h('div', { class: 'rec-bar', hidden: true }, recStatus, recPlay,
    iconButton('trash', 'Supprimer le message', () => { clearRecording(); subject.focus(); }), recAudio);
  const ideas = h('div', { class: 'ideas' });
  const duration = range('studio-duration', 1, 15, 5, 'Durée');
  const level = range('studio-level', 1, 5, 3, 'Niveau');
  const durationOut = h('output', { for: 'studio-duration' });
  const levelOut = h('output', { for: 'studio-level' });
  const levelHint = h('p', { class: 'hint' });
  const error = h('p', { class: 'form-error', role: 'alert' });
  const form = h('form', { class: 'studio-form', novalidate: true },
    h('div', { class: 'subject-box' }, subject, recButton),
    recBar,
    ideas,
    h('div', { class: 'format' },
      h('div', { class: 'format-head' }, h('label', { for: 'studio-duration', text: 'Durée' }), durationOut),
      duration,
      h('p', { class: 'hint', text: "Durée approximative : de l'essentiel en une minute à un quart d'heure." }),
      h('div', { class: 'format-head' }, h('label', { for: 'studio-level', text: 'Niveau' }), levelOut),
      level,
      levelHint,
    ),
    h('button', { type: 'submit', class: 'vk-btn vk-btn-signal is-wide', text: "Générer l'épisode" }),
    h('p', { class: 'hint center', text: 'Gratuit et sans inscription, avec un nombre de créations limité par jour. Chaque épisode créé rejoint la discothèque publique.' }),
  );

  // ---- Suivi --------------------------------------------------------------------
  const stepList = h('ol', { class: 'steps' }, ...STEPS.map(([step, title, note]) =>
    h('li', { 'data-step': step }, h('span', { text: title }), h('small', { text: note }))));
  const bar = h('span');
  const elapsedOut = h('span');
  const remainingOut = h('span');
  const announce = h('p', { class: 'vk-sr', role: 'status' });
  const retry = h('button', { type: 'button', class: 'vk-btn is-wide', hidden: true, text: 'Modifier le sujet et réessayer' });
  const giveUp = h('button', { type: 'button', class: 'link-btn', hidden: true, text: 'Arrêter le suivi et revenir au formulaire' });
  const progress = h('div', { class: 'progress', hidden: true },
    h('p', { class: 'progress-lead', text: "Vous pouvez quitter l'app : la création continue, et l'épisode vous attendra ici." }),
    stepList,
    h('div', { class: 'progress-bar' }, bar),
    h('p', { class: 'progress-time', 'aria-hidden': 'true' }, elapsedOut, remainingOut),
    announce,
    giveUp,
  );
  const result = h('div', { class: 'result', hidden: true });

  const el = h('section', { class: 'tab' },
    h('header', { class: 'tab-head' },
      h('h1', { class: 'display', text: 'Créer un épisode' }),
      h('p', { class: 'muted', text: 'Vokso écrit le texte, dessine la pochette et enregistre la voix.' }),
    ),
    h('div', { class: 'tab-body' }, form, progress, result, error, retry),
  );

  let mode: GenerationMode = 'text';
  let recorder: MediaRecorder | null = null;
  let recorded: File | null = null;
  let recTimer = 0;
  let tracker: GenerationTracker | null = null;
  let tick = 0;
  let pollTimer = 0;
  let connectionLost = false;

  // ---- Format : durée et niveau -------------------------------------------------
  const fill = (input: HTMLInputElement): void => {
    input.style.setProperty('--pct', `${(Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min)) * 100}%`);
  };
  function syncFormat(): void {
    durationOut.textContent = `≈ ${duration.value} min`;
    duration.setAttribute('aria-valuetext', `environ ${duration.value} ${Number(duration.value) > 1 ? 'minutes' : 'minute'}`);
    const [name, hint] = LEVELS[Number(level.value)];
    levelOut.textContent = name;
    levelHint.textContent = hint;
    level.setAttribute('aria-valuetext', name);
    fill(duration);
    fill(level);
  }
  duration.addEventListener('input', syncFormat);
  level.addEventListener('input', syncFormat);
  syncFormat();

  function setError(message: string, soft = false): void {
    error.textContent = message;
    error.classList.toggle('is-soft', soft);
  }

  // ---- Idées, tirées au hasard à chaque ouverture ---------------------------------
  function drawIdeas(): void {
    clear(ideas);
    const pool = IDEAS.slice();
    ideas.appendChild(h('span', { class: 'vk-label', text: 'Idées' }));
    for (let i = 0; i < 4; i++) {
      const [idea] = pool.splice(Math.floor(Math.random() * pool.length), 1);
      ideas.appendChild(h('button', { type: 'button', class: 'chip', text: idea, onclick: () => { subject.value = idea; setError(''); } }));
    }
  }
  drawIdeas();

  // ---- Message vocal : il remplace le sujet écrit tant qu'il est enregistré ---------
  function stopRecording(): void {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }

  function clearRecording(): void {
    stopRecording();
    // Dictée abandonnée en cours de route : son arrêt (asynchrone) ne doit plus rien afficher.
    recorder = null;
    recorded = null;
    mode = 'text';
    recAudio.pause();
    recAudio.removeAttribute('src');
    recBar.hidden = true;
    ideas.hidden = false;
    subject.disabled = false;
    subject.placeholder = 'Écrivez un sujet, ou dictez-le au micro';
    recButton.classList.remove('is-recording');
    recButton.setAttribute('aria-label', 'Dicter le sujet au micro');
  }

  recPlay.addEventListener('click', () => {
    if (recAudio.paused) { player.pause(); recAudio.play().catch(() => undefined); } else recAudio.pause();
  });
  recAudio.addEventListener('play', () => recPlay.classList.add('is-playing'));
  ['pause', 'ended'].forEach((name) => recAudio.addEventListener(name, () => recPlay.classList.remove('is-playing')));

  recButton.addEventListener('click', async () => {
    setError('');
    if (recorder && recorder.state === 'recording') { stopRecording(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      setError("L'enregistrement n'est pas disponible sur cet appareil : écrivez plutôt votre sujet.");
      return;
    }
    let stream: MediaStream;
    try {
      player.pause();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      clearRecording();
      setError("Impossible d'accéder au micro. Autorisez-le dans les réglages du téléphone, ou écrivez votre sujet.");
      return;
    }
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const rec = new MediaRecorder(stream);
    recorder = rec;
    rec.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
    rec.onstop = () => {
      clearInterval(recTimer);
      stream.getTracks().forEach((track) => track.stop());
      if (recorder !== rec) return;
      const type = rec.mimeType || 'audio/webm';
      recorded = new File([new Blob(chunks, { type })], `message-${Date.now()}.${extensionFor(type)}`, { type });
      mode = 'audio';
      recAudio.src = URL.createObjectURL(recorded);
      recPlay.hidden = false;
      recButton.classList.remove('is-recording');
      recButton.setAttribute('aria-label', 'Recommencer la dictée');
      subject.placeholder = 'Message vocal enregistré';
      recStatus.textContent = `Message vocal prêt · ${fmt((Date.now() - startedAt) / 1000)}`;
      haptic('success');
    };
    rec.start();
    haptic('tap');
    recorded = null;
    subject.value = '';
    subject.disabled = true;
    subject.placeholder = 'Je vous écoute…';
    ideas.hidden = true;
    recBar.hidden = false;
    recPlay.hidden = true;
    recButton.classList.add('is-recording');
    recButton.setAttribute('aria-label', 'Arrêter la dictée');
    const showTime = (): void => {
      const ms = Date.now() - startedAt;
      recStatus.textContent = `Dictez votre sujet… ${fmt(ms / 1000)} / ${fmt(MAX_RECORDING_MS / 1000)}`;
      if (ms >= MAX_RECORDING_MS) stopRecording();
    };
    showTime();
    recTimer = window.setInterval(showTime, 250);
  });

  // ---- Suivi de la génération -----------------------------------------------------
  function drawSteps(step: string, failed = false): void {
    const line = stepLine(step, tracker ? tracker.mode : mode);
    const index = STEP_ORDER.indexOf(line);
    let changed = false;
    stepList.querySelectorAll('li').forEach((li) => {
      const i = STEP_ORDER.indexOf(li.getAttribute('data-step') || '');
      const active = i === index && !failed;
      if (active && !li.classList.contains('is-active')) changed = true;
      li.classList.toggle('is-active', active);
      li.classList.toggle('is-done', i < index);
      li.classList.toggle('is-failed', failed && i === index);
    });
    const note = stepList.querySelector('[data-step="text"] small');
    if (note) note.textContent = step === 'lengthen' ? LENGTHEN_NOTE : STEPS[2][2];
    // Annonce (lecteurs d'écran) seulement au changement d'étape, pas à chaque seconde.
    if (changed) announce.textContent = stepList.querySelector('li.is-active span')?.textContent || '';
  }

  function drawTime(): void {
    if (!tracker) return;
    const view = tracker.view();
    bar.style.width = `${view.percent}%`;
    elapsedOut.textContent = `${fmt(view.elapsed)} écoulées`;
    remainingOut.textContent = connectionLost ? 'Connexion perdue, nouvelle tentative…' : view.remaining;
    // Réseau absent ou création bloquée : l'écran ne doit pas rester sans issue.
    giveUp.hidden = !connectionLost && !view.overdue;
    drawSteps(view.step);
  }

  function stopTracking(): void {
    clearInterval(tick);
    clearInterval(pollTimer);
    tracker = null;
    connectionLost = false;
  }

  function startTracking(jobMode: GenerationMode, minutes: number): void {
    stopTracking();
    tracker = new GenerationTracker(minutes, jobMode);
    form.hidden = true;
    result.hidden = true;
    retry.hidden = true;
    progress.hidden = false;
    progress.classList.remove('is-done', 'is-failed');
    giveUp.hidden = true;
    (stepList.querySelector('[data-step="transcription"]') as HTMLElement).hidden = jobMode !== 'audio';
    drawTime();
    tick = window.setInterval(drawTime, 1000);
  }

  function showForm(): void {
    stopTracking();
    store.setPendingJob(null);
    form.hidden = false;
    progress.hidden = true;
    result.hidden = true;
    retry.hidden = true;
  }

  /** Échec : l'étape en cause reste visible, avec le message et un bouton pour revenir au formulaire. */
  function fail(message: string, soft = false): void {
    const step = tracker ? tracker.step : 'queued';
    drawSteps(step, !soft);
    stopTracking();
    store.setPendingJob(null);
    progress.classList.add('is-failed');
    setError(message, soft);
    retry.hidden = false;
    haptic('error');
  }

  function finish(job: JobStatus, jobMode: GenerationMode): void {
    stopTracking();
    store.setPendingJob(null);
    const ep = api.episodeFromJob(job, jobMode);
    if (!ep) { fail('La création a échoué. Réessayez dans un instant.'); return; }
    remember([ep]);
    store.addCreated(ep);
    haptic('success');
    progress.classList.add('is-done');
    stepList.querySelectorAll('li').forEach((li) => { li.classList.remove('is-active'); li.classList.add('is-done'); });
    bar.style.width = '100%';
    announce.textContent = "C'est prêt ! Voici votre épisode.";
    window.setTimeout(() => showResult(ep), 900);
  }

  function showResult(ep: Episode): void {
    progress.hidden = true;
    clear(result);
    result.setAttribute('data-ep', ep.id);
    append(result,
      cover(ep, 'result-cover'),
      h('span', { class: 'vk-label', text: ['Votre épisode est prêt', formatLabel(ep)].filter(Boolean).join(' · ') }),
      h('h2', { class: 'result-title', text: cleanTitle(ep.title) || 'Votre épisode' }),
      h('div', { class: 'result-actions' },
        playButton(ep, 'is-large'),
        h('button', { type: 'button', class: 'vk-btn vk-btn-signal', text: "Ouvrir l'épisode", onclick: () => nav.open(`episode/${ep.id}`) }),
      ),
      h('button', { type: 'button', class: 'vk-btn is-wide', text: 'En créer un autre', onclick: () => { subject.value = ''; clearRecording(); drawIdeas(); showForm(); } }),
    );
    result.hidden = false;
  }

  function poll(jobId: string, jobMode: GenerationMode): void {
    let failures = 0;
    let waiting = false;
    const check = async (): Promise<void> => {
      // App en arrière-plan : le système suspend le réseau, on attend le retour.
      if (waiting || document.hidden) return;
      waiting = true;
      try {
        const job = await api.generationStatus(jobId);
        failures = 0;
        if (job.status === 'done') finish(job, jobMode);
        else if (job.status === 'error') fail(job.error || 'La création a échoué. Réessayez dans un instant.', job.unavailable);
        else if (tracker) { tracker.update(job); drawTime(); }
        connectionLost = false;
      } catch (err) {
        // Réseau coupé : la création continue côté serveur, on réessaie sans abandonner.
        if (err instanceof api.ApiError && err.status === 404) fail('Le suivi de cette création est introuvable.');
        else if (++failures >= MAX_POLL_FAILURES) { connectionLost = true; drawTime(); }
      } finally {
        waiting = false;
      }
    };
    pollTimer = window.setInterval(check, POLL_EVERY_MS);
    void check();
  }

  retry.addEventListener('click', () => { setError(''); showForm(); });
  giveUp.addEventListener('click', () => {
    showForm();
    setError("Suivi arrêté. Si la création aboutit, l'épisode apparaîtra dans la discothèque.", true);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setError('');
    subject.blur();
    if (recorder && recorder.state === 'recording') { setError("Arrêtez d'abord la dictée en touchant le carré."); return; }
    const minutes = Number(duration.value);
    const jobMode = mode;
    let request: Promise<string>;
    if (jobMode === 'text') {
      const text = subject.value.trim();
      if (!text) { setError('Indiquez un sujet pour votre épisode.'); subject.focus(); return; }
      request = api.generateFromText(text, minutes, Number(level.value));
    } else {
      if (!recorded) { setError("Arrêtez d'abord la dictée."); return; }
      request = api.generateFromAudio(recorded, minutes, Number(level.value));
    }
    recAudio.pause();
    startTracking(jobMode, minutes);
    try {
      const jobId = await request;
      store.setPendingJob({ id: jobId, mode: jobMode, minutes });
      poll(jobId, jobMode);
    } catch (err) {
      showForm();
      setError(err instanceof Error ? err.message : 'La création a échoué.');
      haptic('error');
    }
  });

  // Création lancée avant la fermeture de l'app : le suivi reprend.
  const pending = store.pendingJob();
  if (pending) {
    startTracking(pending.mode, pending.minutes);
    poll(pending.id, pending.mode);
  }

  return { el, show: () => undefined };
}
