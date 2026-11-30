/* Onglet « Discothèque » : tous les épisodes, par rayon ou par recherche. */
import { remember, store } from '../app';
import * as api from '../lib/api';
import type { Category, Episode } from '../lib/types';
import { episodeRow, notice, spinner } from '../ui/components';
import { clear, h, icon } from '../ui/dom';

const PAGE_SIZE = 24;
const SEARCH_DELAY_MS = 350;
const MIN_QUERY_LENGTH = 2;

export function createCatalog(): { el: HTMLElement; show(category?: string): void } {
  const input = h('input', {
    type: 'search', class: 'search-input', placeholder: 'Chercher un sujet', 'aria-label': 'Chercher un épisode',
    autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'search', maxlength: 100,
  });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Rayons' });
  const list = h('div', { class: 'rows' });
  const footer = h('div', { class: 'list-footer' });
  const scroller = h('section', { class: 'tab' },
    h('header', { class: 'tab-head' },
      h('h1', { class: 'display', text: 'Discothèque' }),
      h('label', { class: 'search' }, icon('search'), input),
      chips,
    ),
    h('div', { class: 'tab-body' }, list, footer),
  );

  let category = '';
  let query = '';
  let offset = 0;
  let done = false;
  let busy = false;
  let started = false;
  /** Change à chaque nouvelle liste : une réponse tardive d'une ancienne liste est ignorée. */
  let listId = 0;
  let searchTimer = 0;

  function drawChips(categories: Category[]): void {
    clear(chips);
    [{ label: '' }, ...categories].forEach((cat) => {
      chips.appendChild(h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(cat.label === category), text: cat.label || 'Tout',
        onclick: () => { if (cat.label !== category) { category = cat.label; input.value = ''; query = ''; reset(); } },
      }));
    });
  }

  function syncChips(): void {
    chips.querySelectorAll('.chip').forEach((chip) => {
      const active = (chip.textContent === 'Tout' ? '' : chip.textContent) === category;
      chip.setAttribute('aria-pressed', String(active));
      if (active) chip.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  }

  function reset(): void {
    listId++;
    offset = 0;
    done = false;
    busy = false;
    clear(list);
    syncChips();
    scroller.scrollTop = 0;
    void more();
  }

  async function more(): Promise<void> {
    if (busy || done) return;
    busy = true;
    const id = listId;
    clear(footer);
    footer.appendChild(spinner());
    try {
      let episodes: Episode[];
      if (query) {
        episodes = await api.search(query);
        done = true;
      } else {
        episodes = await api.listing({ limit: PAGE_SIZE, offset, category });
        offset += PAGE_SIZE;
        done = episodes.length < PAGE_SIZE;
      }
      if (id !== listId) return;
      remember(episodes).forEach((ep) => list.appendChild(episodeRow(ep)));
      clear(footer);
      if (!list.childElementCount) {
        footer.appendChild(notice(query ? `Aucun épisode pour « ${query} ».` : 'Aucun épisode dans ce rayon pour le moment.'));
      }
    } catch (error) {
      if (id !== listId) return;
      clear(footer);
      footer.appendChild(notice(error instanceof Error ? error.message : 'Chargement impossible.', { label: 'Réessayer', run: () => void more() }));
    } finally {
      if (id === listId) {
        busy = false;
        // Écran plus haut que la première page : on enchaîne sans attendre un défilement.
        if (!done && nearBottom()) void more();
      }
    }
  }

  const nearBottom = (): boolean => scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 600;
  scroller.addEventListener('scroll', () => { if (nearBottom() && !footer.querySelector('.notice')) void more(); }, { passive: true });

  input.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      const next = input.value.trim();
      const effective = next.length >= MIN_QUERY_LENGTH ? next : '';
      if (effective === query) return;
      query = effective;
      if (query) category = '';
      reset();
    }, SEARCH_DELAY_MS);
  });
  input.addEventListener('keydown', (event) => { if ((event as KeyboardEvent).key === 'Enter') input.blur(); });

  function start(): void {
    started = true;
    drawChips(store.cached<Category[]>('cache.categories') || []);
    api.categories().then((categories) => { store.cache('cache.categories', categories); drawChips(categories); }).catch(() => undefined);
    void more();
  }

  return {
    el: scroller,
    /** Affiche l'onglet ; `rayon` vient d'un rayon touché sur l'accueil. */
    show(rayon?: string): void {
      if (rayon !== undefined && rayon !== category) {
        category = rayon;
        query = '';
        input.value = '';
        if (started) { reset(); return; }
      }
      if (!started) start();
    },
  };
}
