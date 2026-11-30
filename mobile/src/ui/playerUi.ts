/* Lecteur : barre réduite au-dessus des onglets et lecteur plein écran. */
import { player } from '../app';
import { haptic } from '../lib/native';
import { SKIP_BACK, SKIP_FORWARD, type PlayerState } from '../lib/player';
import { cleanTitle, fmt, metaLabel } from '../lib/text';
import { closeSheet, openFromSheet, openSheet } from '../router';
import { cover } from './components';
import { clear, h, icon, iconButton, toast } from './dom';

const rateLabel = (rate: number): string => `${String(rate).replace('.', ',')}×`;

/** Barre réduite : pochette, titre, lecture / pause ; un appui ouvre le lecteur complet. */
export function createMiniPlayer(): HTMLElement {
  const art = h('span', { class: 'mini-art' });
  const title = h('span', { class: 'mini-title' });
  const progress = h('span', { class: 'mini-progress' }, h('i'));
  const toggle = h('button', { type: 'button', class: 'vk-play', 'aria-pressed': 'false', 'aria-label': 'Lecture', onclick: () => { haptic('tap'); togglePlayback(); } },
    icon('play', 'i-play'), icon('pause', 'i-pause'));
  const open = h('button', { type: 'button', class: 'mini-open', 'aria-label': 'Ouvrir le lecteur', onclick: () => openSheet(playerSheet(), 'Lecteur') }, art, title);
  const bar = h('div', { class: 'mini', hidden: true }, open, toggle, progress);

  let shownId = '';
  let lastError: string | null = null;
  player.subscribe((state) => {
    const ep = state.episode;
    bar.hidden = !ep;
    document.body.classList.toggle('has-mini', !!ep);
    if (!ep) { shownId = ''; return; }
    if (ep.id !== shownId) {
      shownId = ep.id;
      clear(art);
      art.appendChild(cover(ep, 'mini-cover'));
      title.textContent = cleanTitle(ep.title);
    }
    bar.classList.toggle('is-playing', state.playing);
    toggle.setAttribute('aria-pressed', String(state.playing));
    toggle.setAttribute('aria-label', state.playing ? 'Pause' : 'Lecture');
    toggle.classList.toggle('is-loading', state.loading);
    (progress.firstElementChild as HTMLElement).style.width = `${state.duration ? (state.time / state.duration) * 100 : 0}%`;
    if (state.error && state.error !== lastError) toast(state.error);
    lastError = state.error;
  });
  return bar;
}

function togglePlayback(): void {
  if (player.state.playing) player.pause(); else player.play();
}

/** Lecteur complet : pochette, position, ± secondes, vitesse. */
function playerSheet(): HTMLElement {
  const art = h('div', { class: 'now-art' });
  const label = h('span', { class: 'vk-label' });
  const title = h('h2', { class: 'now-title' });
  const seek = h('input', { type: 'range', class: 'seek', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Position de lecture' });
  const elapsed = h('span', { text: '0:00' });
  const total = h('span', { text: '–' });
  const toggle = h('button', { type: 'button', class: 'vk-play is-xl', 'aria-pressed': 'false', 'aria-label': 'Lecture', onclick: () => { haptic('tap'); togglePlayback(); } },
    icon('play', 'i-play'), icon('pause', 'i-pause'));
  const rate = h('button', { type: 'button', class: 'pill', 'aria-label': 'Vitesse de lecture', onclick: () => { rate.textContent = rateLabel(player.nextRate()); } });
  const node = h('div', { class: 'now' },
    h('div', { class: 'now-top' },
      iconButton('down', 'Fermer le lecteur', closeSheet),
      h('span', { class: 'vk-label', text: 'Lecture en cours' }),
      rate,
    ),
    art,
    h('div', { class: 'now-meta' }, label, title),
    seek,
    h('div', { class: 'now-times' }, elapsed, total),
    h('div', { class: 'now-controls' },
      h('button', { type: 'button', class: 'skip', 'aria-label': `Reculer de ${SKIP_BACK} secondes`, onclick: () => player.skip(-SKIP_BACK) }, icon('back15'), h('small', { text: String(SKIP_BACK) })),
      toggle,
      h('button', { type: 'button', class: 'skip', 'aria-label': `Avancer de ${SKIP_FORWARD} secondes`, onclick: () => player.skip(SKIP_FORWARD) }, icon('forward30'), h('small', { text: String(SKIP_FORWARD) })),
    ),
    h('button', { type: 'button', class: 'vk-btn now-open', text: "Voir l'épisode", onclick: () => { const ep = player.state.episode; if (ep) openFromSheet(`episode/${ep.id}`); } }),
  );

  let shownId = '';
  let dragging = false;
  const fill = (): void => seek.style.setProperty('--pct', `${Number(seek.value) / 10}%`);
  seek.addEventListener('input', () => {
    dragging = true;
    elapsed.textContent = fmt(Number(seek.value) / 1000 * player.state.duration) || '0:00';
    fill();
  });
  seek.addEventListener('change', () => {
    dragging = false;
    player.seek(Number(seek.value) / 1000 * player.state.duration);
  });

  const render = (state: PlayerState): void => {
    if (!node.isConnected && shownId) { unsubscribe(); return; }
    const ep = state.episode;
    if (!ep) return;
    if (ep.id !== shownId) {
      shownId = ep.id;
      clear(art);
      art.appendChild(cover(ep, 'now-cover'));
      label.textContent = metaLabel(ep) || 'Épisode';
      title.textContent = cleanTitle(ep.title);
    }
    node.classList.toggle('is-playing', state.playing);
    toggle.setAttribute('aria-pressed', String(state.playing));
    toggle.setAttribute('aria-label', state.playing ? 'Pause' : 'Lecture');
    toggle.classList.toggle('is-loading', state.loading);
    rate.textContent = rateLabel(state.rate);
    seek.disabled = !state.duration;
    total.textContent = fmt(state.duration) || '–';
    if (!dragging) {
      seek.value = String(state.duration ? Math.round(state.time / state.duration * 1000) : 0);
      elapsed.textContent = fmt(state.time) || '0:00';
      fill();
    }
  };
  const unsubscribe = player.subscribe(render);
  return node;
}
