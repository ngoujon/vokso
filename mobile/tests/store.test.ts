import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Store, type KeyValue } from '../src/lib/store.ts';
import type { Episode } from '../src/lib/types.ts';

function memory(): KeyValue & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
  };
}

const episode = (id: string): Episode => ({ id, title: `Épisode ${id}`, image_url: `${id}.webp`, audio_url: `${id}.mp3` });

test('les créations sont gardées sans doublon, la plus récente en premier', () => {
  const store = new Store(memory());
  store.addCreated(episode('a'));
  store.addCreated(episode('b'));
  store.addCreated(episode('a'));
  assert.deepEqual(store.created().map((ep) => ep.id), ['a', 'b']);
});

test('les écoutes récentes sont plafonnées', () => {
  const store = new Store(memory());
  for (let i = 0; i < 40; i++) store.addRecent(episode(`e${i}`));
  assert.equal(store.recents().length, 30);
  assert.equal(store.recents()[0].id, 'e39');
});

test('la position de reprise est oubliée au début et à la fin de l\'épisode', () => {
  const store = new Store(memory());
  store.setPosition('a', 2, 300);
  assert.equal(store.position('a'), 0, 'trop tôt pour reprendre');
  store.setPosition('a', 120.7, 300);
  assert.equal(store.position('a'), 120);
  store.setPosition('a', 297, 300);
  assert.equal(store.position('a'), 0, 'épisode terminé');
  store.setPosition('b', 50, NaN);
  assert.equal(store.position('b'), 50, 'durée encore inconnue');
});

test('un téléchargement se retrouve par épisode et se retire', () => {
  const store = new Store(memory());
  store.addDownload({ episode: episode('a'), audio: 'episodes/a.mp3', cover: 'episodes/a.webp' });
  store.addDownload({ episode: episode('a'), audio: 'episodes/a.mp3', cover: 'episodes/a.webp' });
  assert.equal(store.downloads().length, 1);
  assert.equal(store.download('a')?.audio, 'episodes/a.mp3');
  store.removeDownload('a');
  assert.equal(store.download('a'), undefined);
});

test('la génération en cours survit à un redémarrage', () => {
  const kv = memory();
  new Store(kv).setPendingJob({ id: 'job_1', mode: 'audio', minutes: 5 });
  assert.deepEqual(new Store(kv).pendingJob(), { id: 'job_1', mode: 'audio', minutes: 5 });
  new Store(kv).setPendingJob(null);
  assert.equal(new Store(kv).pendingJob(), null);
});

test('les abonnés sont prévenus des changements de bibliothèque, pas des positions', () => {
  const store = new Store(memory());
  let calls = 0;
  const stop = store.subscribe(() => { calls++; });
  store.addCreated(episode('a'));
  store.setPosition('a', 30, 300);
  store.cache('cache.catalog', []);
  assert.equal(calls, 1);
  stop();
  store.addCreated(episode('b'));
  assert.equal(calls, 1);
});

test('des données illisibles ou un stockage plein ne cassent pas l\'app', () => {
  const kv = memory();
  kv.data.set('vokso.created', '{pas du json');
  assert.deepEqual(new Store(kv).created(), []);
  const full = new Store({ getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => undefined });
  assert.doesNotThrow(() => full.addCreated(episode('a')));
});

test('clear efface les données de l\'app et rien d\'autre', () => {
  const kv = memory();
  kv.data.set('autre', 'x');
  const store = new Store(kv);
  store.addCreated(episode('a'));
  store.setPosition('a', 30, 300);
  store.cache('cache.catalog', [episode('a')]);
  store.clear();
  assert.deepEqual([...kv.data.keys()], ['autre']);
});
