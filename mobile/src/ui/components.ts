/* Composants communs aux écrans : pochette, bouton lecture, ligne d'épisode. */
import { nav, player, store } from '../app';
import { imageUrl } from '../lib/api';
import { haptic, localFileUrl } from '../lib/native';
import { cleanTitle, metaLabel } from '../lib/text';
import type { Episode } from '../lib/types';
import { h, icon } from './dom';

/** Pochette de l'épisode : le fichier téléchargé s'il existe, sinon l'image en ligne. */
export function cover(ep: Episode, className = 'cover'): HTMLImageElement {
  const img = h('img', { class: className, alt: '', loading: 'lazy', decoding: 'async', width: 400, height: 400 });
  const online = imageUrl(ep.image_url);
  const download = store.download(ep.id);
  if (download) localFileUrl(download.cover).then((src) => { img.src = src; }, () => { img.src = online; });
  else img.src = online;
  img.addEventListener('error', () => img.classList.add('is-missing'), { once: true });
  return img;
}

/** Bouton lecture / pause d'un épisode ; son état suit le lecteur (syncPlayButtons). */
export function playButton(ep: Episode, className = ''): HTMLButtonElement {
  const button = h('button', {
    type: 'button',
    class: `vk-play ${className}`.trim(),
    'data-play': ep.id,
    'aria-pressed': 'false',
    'aria-label': `Écouter « ${cleanTitle(ep.title)} »`,
    onclick: (event: Event) => {
      event.stopPropagation();
      haptic('tap');
      player.toggle(ep);
    },
  }, icon('play', 'i-play'), icon('pause', 'i-pause'));
  syncPlayButton(button);
  return button;
}

function syncPlayButton(button: Element): void {
  const { episode, playing, loading } = player.state;
  const current = episode?.id === button.getAttribute('data-play');
  button.setAttribute('aria-pressed', current && playing ? 'true' : 'false');
  button.classList.toggle('is-loading', current && loading);
  button.closest('[data-ep]')?.classList.toggle('is-playing', current && playing);
}

/** Met à jour tous les boutons lecture affichés. */
export function syncPlayButtons(): void {
  document.querySelectorAll('[data-play]').forEach(syncPlayButton);
}

/** Vumètre animé pendant la lecture. */
export function meter(): HTMLSpanElement {
  return h('span', { class: 'vk-meter', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
}

/** Ligne d'une liste : pochette, titre, catégorie et format, bouton lecture. */
export function episodeRow(ep: Episode, label = metaLabel(ep)): HTMLElement {
  const open = () => nav.open(`episode/${ep.id}`);
  return h('article', { class: 'row', 'data-ep': ep.id },
    h('button', { type: 'button', class: 'row-main', onclick: open },
      cover(ep, 'row-cover'),
      h('span', { class: 'row-text' },
        h('span', { class: 'row-title', text: cleanTitle(ep.title) || 'Sans titre' }),
        h('span', { class: 'vk-label row-meta' }, label, meter()),
      ),
    ),
    playButton(ep),
  );
}

export function sectionTitle(label: string, title: string): HTMLElement {
  return h('header', { class: 'section-title' },
    h('span', { class: 'vk-label', text: label }),
    h('h2', { class: 'display', text: title }),
  );
}

/** État vide ou erreur, avec une action facultative. */
export function notice(message: string, action?: { label: string; run: () => void }): HTMLElement {
  return h('div', { class: 'notice' },
    h('p', { text: message }),
    action && h('button', { type: 'button', class: 'vk-btn', onclick: action.run, text: action.label }),
  );
}

export function spinner(label = 'Chargement…'): HTMLElement {
  return h('p', { class: 'loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), label);
}

/** En-tête d'une page ouverte par-dessus les onglets. */
export function pageHeader(title: string, ...actions: HTMLElement[]): HTMLElement {
  return h('header', { class: 'page-bar' },
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Retour', onclick: () => nav.back() }, icon('back')),
    h('span', { class: 'page-bar-title', text: title }),
    h('span', { class: 'page-bar-actions' }, ...actions),
  );
}
