import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

(globalThis as Record<string, unknown>).__ORIGIN__ = 'https://vokso.test';
const api = await import('../src/lib/api.ts');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function stubFetch(status: number, body: unknown): Array<{ url: string; init: RequestInit }> {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}

test('listing appelle le bon site et écarte les épisodes sans audio ou sans image', async () => {
  const calls = stubFetch(200, { data: [
    { id: 'a', title: 'A', audio_url: 'a.mp3', image_url: 'a.webp' },
    { id: 'b', title: 'B', audio_url: '', image_url: 'b.webp' },
  ] });
  const episodes = await api.listing({ limit: 24, offset: 48, category: 'Arts & lettres' });
  assert.deepEqual(episodes.map((ep) => ep.id), ['a']);
  assert.equal(calls[0].url, 'https://vokso.test/api/listing?limit=24&offset=48&category=Arts+%26+lettres');
  assert.equal(calls[0].init.credentials, 'omit');
});

test('une erreur de l\'API garde son message, son statut et son code', async () => {
  stubFetch(429, { error: 'Limite atteinte pour aujourd\'hui.', code: 'limit_reached' });
  await assert.rejects(api.generateFromText('Sujet', 5, 3), (error: unknown) => {
    assert.ok(error instanceof api.ApiError);
    assert.equal(error.message, "Limite atteinte pour aujourd'hui.");
    assert.equal(error.status, 429);
    assert.equal(error.code, 'limit_reached');
    return true;
  });
});

test('une réponse illisible ou un réseau coupé donnent un message clair', async () => {
  stubFetch(502, '<html>Bad gateway</html>');
  await assert.rejects(api.categories(), /Une erreur est survenue/);
  globalThis.fetch = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
  await assert.rejects(api.categories(), (error: unknown) => error instanceof api.ApiError && error.status === 0 && /Connexion impossible/.test(error.message));
});

test('la génération envoie sujet, durée et niveau', async () => {
  const calls = stubFetch(202, { job_id: 'job_abc' });
  assert.equal(await api.generateFromText('Les volcans', 7, 4), 'job_abc');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { input: 'Les volcans', duration: 7, level: 4 });
});

test('le message vocal part en formulaire, sans en-tête Content-Type imposé', async () => {
  const calls = stubFetch(202, { job_id: 'job_audio' });
  const file = new File(['x'], 'message.m4a', { type: 'audio/mp4' });
  assert.equal(await api.generateFromAudio(file, 5, 3), 'job_audio');
  const body = calls[0].init.body as FormData;
  assert.ok(body instanceof FormData);
  assert.equal((body.get('audio') as File).name, 'message.m4a');
  assert.equal(body.get('duration'), '5');
  assert.equal(calls[0].init.headers, undefined);
});

test('episodeFromJob ne crée un épisode que si tout est prêt', () => {
  const job = {
    status: 'done', step: 'done', progress: 100, elapsed: null, estimate: null, error: null, unavailable: false,
    generation_id: 'gen_1', slug: 'les-volcans', url: '/podcast/les-volcans', title: 'Les volcans',
    image: 'gen_1.webp', audio: 'gen_1.mp3', duration_minutes: 5, level: 3, level_label: 'Approfondi',
  };
  const ep = api.episodeFromJob(job, 'text');
  assert.equal(ep?.id, 'gen_1');
  assert.equal(ep?.audio_url, 'gen_1.mp3');
  assert.equal(ep?.url, '/podcast/les-volcans');
  assert.equal(api.episodeFromJob({ ...job, audio: null }, 'text'), null);
});

test('les adresses des fichiers sont encodées', () => {
  assert.equal(api.imageUrl('a b.webp'), 'https://vokso.test/static/images/a%20b.webp');
  assert.equal(api.audioUrl('gen_1.mp3'), 'https://vokso.test/static/audios/gen_1.mp3');
});
