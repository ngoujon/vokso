/* Onglet « Bibliothèque » : mes créations, mes téléchargements, mes écoutes récentes. */
import { nav, store } from '../app';
import { isNative } from '../lib/native';
import type { Episode } from '../lib/types';
import { episodeRow, notice, sectionTitle } from '../ui/components';
import { append, clear, h, iconButton } from '../ui/dom';

export function createLibrary(): { el: HTMLElement; show(): void } {
  const body = h('div', { class: 'tab-body' });
  const el = h('section', { class: 'tab' },
    h('header', { class: 'tab-head has-action' },
      h('h1', { class: 'display', text: 'Bibliothèque' }),
      iconButton('info', 'À propos de Vokso', () => nav.open('a-propos')),
    ),
    body,
  );

  const section = (label: string, title: string, episodes: Episode[]): Array<HTMLElement | false> => [
    episodes.length > 0 && sectionTitle(label, title),
    episodes.length > 0 && h('div', { class: 'rows' }, ...episodes.map((ep) => episodeRow(ep))),
  ];

  function draw(): void {
    clear(body);
    const created = store.created();
    const downloads = store.downloads().map((d) => d.episode);
    const recents = store.recents();
    if (!created.length && !downloads.length && !recents.length) {
      body.appendChild(notice(
        'Votre bibliothèque est vide. Créez un épisode ou écoutez-en un : vous les retrouverez ici, sur cet appareil.',
        { label: 'Créer un épisode', run: () => nav.tab('creer') },
      ));
      return;
    }
    append(body,
      ...section('Sur cet appareil', 'Mes créations', created),
      ...section('Hors ligne', 'Téléchargés', downloads),
      ...section('Historique', 'Écoutes récentes', recents),
      !downloads.length && isNative && h('p', { class: 'hint center', text: "Touchez « Télécharger » sur un épisode pour l'écouter sans réseau." }),
    );
  }

  let dirty = true;
  store.subscribe(() => { dirty = true; if (!el.hidden) show(); });
  function show(): void {
    if (!dirty) return;
    dirty = false;
    draw();
  }

  return { el, show };
}
