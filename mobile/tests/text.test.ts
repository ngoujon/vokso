import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanTitle, dailyPick, episodeIdFromLink, episodePath, extensionFor, fmt, formatLabel, metaLabel, paragraphs } from '../src/lib/text.ts';

test('cleanTitle retire le balisage Markdown et les espaces superflus', () => {
  assert.equal(cleanTitle('  **Les volcans**  d\'Islande # '), "Les volcans d'Islande");
  assert.equal(cleanTitle(null), '');
});

test('fmt affiche minutes et secondes, rien pour une durée inconnue', () => {
  assert.equal(fmt(187), '3:07');
  assert.equal(fmt(0), '0:00');
  assert.equal(fmt(Infinity), '');
  assert.equal(fmt(NaN), '');
});

test('les libellés de format ignorent les champs absents', () => {
  assert.equal(formatLabel({ level_label: 'Expert', duration_minutes: 12 }), 'Expert · ≈ 12 min');
  assert.equal(formatLabel({ level_label: null, duration_minutes: null }), '');
  const ep = { id: 'a', title: 't', image_url: 'i', audio_url: 'a', category: 'Science', level_label: 'Survol' };
  assert.equal(metaLabel(ep), 'Science · Survol');
});

test('dailyPick donne la même sélection toute la journée et change le lendemain', () => {
  const list = Array.from({ length: 60 }, (_, i) => i);
  const monday = dailyPick(list, 6, new Date(2026, 10, 30, 8));
  assert.deepEqual(monday, dailyPick(list, 6, new Date(2026, 10, 30, 23)));
  assert.notDeepEqual(monday, dailyPick(list, 6, new Date(2026, 11, 1)));
  assert.equal(new Set(monday).size, 6);
  assert.equal(list.length, 60, 'la liste source ne doit pas être modifiée');
  assert.deepEqual(dailyPick([1, 2], 6), dailyPick([1, 2], 6));
});

test('paragraphs découpe le texte et retire le balisage', () => {
  assert.deepEqual(paragraphs('## Titre\n\nUn **mot** fort.\n\n\n  Suite\nsur deux lignes.  '), ['Titre', 'Un mot fort.', 'Suite sur deux lignes.']);
  assert.deepEqual(paragraphs(null), []);
});

test('episodePath préfère le chemin fourni par l\'API', () => {
  assert.equal(episodePath({ id: 'gen_1', slug: 'les-volcans', url: '/podcast/les-volcans' }), '/podcast/les-volcans');
  assert.equal(episodePath({ id: 'gen_1', slug: 'les-volcans' }), '/podcast/les-volcans');
  assert.equal(episodePath({ id: 'gen_1' }), '/podcast/gen_1');
});

test('extensionFor reste dans les formats acceptés par l\'API', () => {
  assert.equal(extensionFor('audio/mp4'), 'm4a');
  assert.equal(extensionFor('audio/ogg;codecs=opus'), 'ogg');
  assert.equal(extensionFor('audio/webm;codecs=opus'), 'webm');
  assert.equal(extensionFor(''), 'webm');
});

test('episodeIdFromLink lit un lien de partage et refuse le reste', () => {
  assert.equal(episodeIdFromLink('https://vokso.fr/podcast/les-volcans'), 'les-volcans');
  assert.equal(episodeIdFromLink('https://vokso.fr/podcast/gen_1-titre?utm=x'), 'gen_1-titre');
  assert.equal(episodeIdFromLink('https://vokso.fr/discotheque'), null);
  assert.equal(episodeIdFromLink('https://vokso.fr/podcast/'), null);
  assert.equal(episodeIdFromLink('https://vokso.fr/podcast/a%20b'), null);
});
