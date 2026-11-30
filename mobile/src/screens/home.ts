/* Onglet « Écouter » : l'épisode à l'antenne, la sélection du jour, les rayons. */
import { nav, remember, store } from '../app';
import * as api from '../lib/api';
import { cleanTitle, dailyPick, metaLabel } from '../lib/text';
import type { Category, Episode } from '../lib/types';
import { cover, episodeRow, meter, notice, playButton, sectionTitle, spinner } from '../ui/components';
import { append, clear, h } from '../ui/dom';

const SELECTION_SIZE = 6;
const CATALOG_SIZE = 60;
const MAX_SHELVES = 8;
const STALE_AFTER_MS = 10 * 60 * 1000;

/** Catalogue mémorisé sans le texte des épisodes (place limitée sur l'appareil). */
const light = (episodes: Episode[]): Episode[] => episodes.map(({ description: _text, ...ep }) => ep);

export function createHome(): { el: HTMLElement; show(): void } {
  const body = h('div', { class: 'tab-body' });
  const el = h('section', { class: 'tab' },
    h('header', { class: 'brand-bar' },
      h('span', { class: 'brand' }, brandMark(), 'Vokso'),
      h('span', { class: 'vk-onair', text: "À l'antenne" }),
    ),
    body,
  );
  let loadedAt = 0;
  let loading = false;

  function draw(episodes: Episode[], shelves: Category[], offline: boolean): void {
    clear(body);
    const selection = dailyPick(episodes, SELECTION_SIZE);
    const [lead, ...rest] = selection;
    const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

    append(body,
      offline && h('p', { class: 'offline-note', text: 'Hors ligne : dernière sélection reçue. Vos téléchargements restent dans la bibliothèque.' }),
      h('article', { class: 'onair', 'data-ep': lead.id },
        h('button', { type: 'button', class: 'onair-cover', 'aria-label': `Ouvrir « ${cleanTitle(lead.title)} »`, onclick: () => nav.open(`episode/${lead.id}`) }, cover(lead)),
        h('div', { class: 'onair-body' },
          h('span', { class: 'vk-label' }, metaLabel(lead) || 'Épisode', meter()),
          h('h1', { class: 'onair-title', text: cleanTitle(lead.title) }),
          h('div', { class: 'onair-actions' },
            playButton(lead, 'is-large'),
            h('button', { type: 'button', class: 'vk-btn onair-open', onclick: () => nav.open(`episode/${lead.id}`), text: "Lire l'épisode" }),
          ),
        ),
      ),
      sectionTitle(`Programme du ${date}`, 'La sélection du jour'),
      h('div', { class: 'rows' }, ...rest.map((ep) => episodeRow(ep))),
    );

    if (shelves.length > 1) {
      append(body,
        sectionTitle('Les rayons', 'Parcourir par thème'),
        h('div', { class: 'shelves' }, ...shelves.slice(0, MAX_SHELVES).map((cat) => {
          const count = Number(cat.podcast_count) || 0;
          const shelf = h('button', { type: 'button', class: 'shelf', onclick: () => nav.tab('discotheque', cat.label) },
            h('strong', { text: cat.label }),
            h('span', { text: `${count} ${count > 1 ? 'épisodes' : 'épisode'}` }),
          );
          if (cat.cover_image) shelf.style.backgroundImage = `url("${api.imageUrl(cat.cover_image)}")`;
          return shelf;
        })),
      );
    }

    append(body,
      h('button', { type: 'button', class: 'create-banner', onclick: () => nav.tab('creer') },
        h('strong', { text: 'Un sujet en une phrase. Un podcast.' }),
        h('span', { text: 'Créer mon épisode →' }),
      ),
    );
  }

  async function load(): Promise<void> {
    if (loading) return;
    loading = true;
    if (!loadedAt) { clear(body); body.appendChild(spinner('Réglage de la fréquence…')); }
    try {
      const [episodes, shelves] = await Promise.all([api.listing({ limit: CATALOG_SIZE }), api.categories().catch(() => [] as Category[])]);
      if (!episodes.length) throw new Error('vide');
      remember(episodes);
      store.cache('cache.catalog', light(episodes));
      store.cache('cache.categories', shelves);
      loadedAt = Date.now();
      draw(episodes, shelves, false);
    } catch {
      const cached = store.cached<Episode[]>('cache.catalog');
      if (cached && cached.length) {
        if (!loadedAt) draw(remember(cached), store.cached<Category[]>('cache.categories') || [], true);
      } else {
        clear(body);
        body.appendChild(notice('Le signal ne passe pas pour le moment. Vérifiez votre connexion.', { label: 'Réessayer', run: () => void load() }));
      }
    } finally {
      loading = false;
    }
  }

  return {
    el,
    /** Appelé à chaque affichage de l'onglet : recharge si la sélection date. */
    show(): void {
      if (Date.now() - loadedAt > STALE_AFTER_MS) void load();
    },
  };
}

function brandMark(): HTMLElement {
  const mark = h('span', { class: 'brand-mark', 'aria-hidden': 'true' });
  mark.innerHTML = '<svg viewBox="218 312 588 382" fill="currentColor"><rect x="258" y="432" width="52" height="160" rx="26"/><rect x="336" y="352" width="52" height="320" rx="26"/><rect x="414" y="402" width="52" height="220" rx="26"/><rect x="500" y="362" width="266" height="52" rx="26" opacity="0.55"/><rect x="500" y="442" width="200" height="52" rx="26" opacity="0.55"/><rect x="500" y="522" width="266" height="52" rx="26" opacity="0.55"/><rect x="500" y="602" width="160" height="52" rx="26" opacity="0.55"/></svg>';
  return mark;
}
