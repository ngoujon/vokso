import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GenerationTracker, remainingLabel, stepLine } from '../src/lib/progress.ts';

const job = (step: string, progress: number, elapsed: number, estimate = 120) => ({ step, progress, elapsed, estimate });

test('la ligne affichée suit le mode et regroupe les étapes internes', () => {
  assert.equal(stepLine('queued', 'text'), 'check');
  assert.equal(stepLine('queued', 'audio'), 'transcription');
  assert.equal(stepLine('lengthen', 'text'), 'text');
  assert.equal(stepLine('media', 'audio'), 'media');
});

test('la barre avance seule, sans dépasser le début de l\'étape suivante', () => {
  const t0 = 1_000_000;
  const tracker = new GenerationTracker(5, 'text', t0);
  assert.equal(tracker.view(t0).percent, 4, 'un minimum visible dès le départ');
  tracker.update(job('text', 12, 10), t0 + 10_000);
  const early = tracker.view(t0 + 12_000).percent;
  const late = tracker.view(t0 + 600_000).percent;
  assert.ok(early >= 12 && late > early);
  assert.ok(late < 30, `plafonné avant « lengthen » (30), obtenu ${late}`);
});

test('la barre ne recule jamais, même si le serveur annonce moins', () => {
  const t0 = 0;
  const tracker = new GenerationTracker(5, 'text', t0);
  tracker.update(job('media', 60, 80), t0 + 80_000);
  const before = tracker.view(t0 + 90_000).percent;
  tracker.update(job('text', 12, 95), t0 + 95_000);
  assert.equal(tracker.step, 'media');
  assert.ok(tracker.view(t0 + 96_000).percent >= before);
});

test('la barre reste sous 100 % tant que le serveur n\'a pas fini', () => {
  const tracker = new GenerationTracker(1, 'audio', 0);
  tracker.update(job('finalizing', 94, 200), 200_000);
  assert.ok(tracker.view(10_000_000).percent <= 97);
});

test('le temps écoulé vient du serveur puis continue localement', () => {
  const tracker = new GenerationTracker(5, 'text', 0);
  tracker.update(job('check', 8, 40), 5_000);
  assert.equal(Math.round(tracker.view(8_000).elapsed), 43);
});

test('une création qui traîne beaucoup trop est signalée, pas un simple retard', () => {
  const tracker = new GenerationTracker(5, 'text', 0);
  tracker.update(job('text', 12, 150), 150_000);
  assert.equal(tracker.view(150_000).overdue, false, 'un peu au-delà des 120 s attendues');
  assert.equal(tracker.view(545_000).overdue, true, 'au-delà de 3 × 120 s + 180 s');
});

test('le temps restant est annoncé en clair', () => {
  assert.equal(remainingLabel(200, false), 'Environ 3 minutes restantes');
  assert.equal(remainingLabel(70, false), 'Environ 1 minute restante');
  assert.equal(remainingLabel(40, false), "Moins d'une minute restante");
  assert.equal(remainingLabel(5, false), 'Encore quelques secondes');
  assert.match(remainingLabel(-30, true), /plus long/);
});
