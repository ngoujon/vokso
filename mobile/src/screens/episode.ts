/* Page d'un épisode : pochette, lecture, téléchargement, partage, texte, signalement. */
import { recall, remember, store } from '../app';
import * as api from '../lib/api';
import { deleteDownload, downloadEpisode, haptic, isNative, shareEpisode } from '../lib/native';
import { cleanTitle, dateLabel, metaLabel, paragraphs } from '../lib/text';
import type { Episode } from '../lib/types';
import { openSheet } from '../router';
import { cover, meter, notice, pageHeader, playButton, spinner } from '../ui/components';
import { append, clear, h, icon, iconButton, toast } from '../ui/dom';
import { reportSheet } from '../ui/reportSheet';

export function episodePage(idOrSlug: string): HTMLElement {
  const body = h('div', { class: 'page-body' });
  const actions = h('span', { class: 'page-bar-actions' });
  const page = h('section', { class: 'page' }, pageHeader('Épisode', actions), body);

  // Épisode connu de l'app : la bibliothèque et les téléchargements restent lisibles hors ligne.
  const local = recall(idOrSlug)
    || store.download(idOrSlug)?.episode
    || [...store.created(), ...store.recents()].find((ep) => ep.id === idOrSlug || ep.slug === idOrSlug);

  function draw(ep: Episode, textPending: boolean): void {
    clear(body);
    clear(actions);
    actions.appendChild(iconButton('share', "Partager l'épisode", () => void share(ep)));

    const text = paragraphs(ep.description);
    append(body,
      h('div', { class: 'ep-hero', 'data-ep': ep.id },
        cover(ep, 'ep-cover'),
        h('span', { class: 'vk-label' }, metaLabel(ep) || 'Épisode', meter()),
        h('h1', { class: 'ep-title', text: cleanTitle(ep.title) || 'Sans titre' }),
        ep.created_at ? h('p', { class: 'ep-date', text: `Publié le ${dateLabel(ep.created_at)} · Généré par IA` }) : null,
        h('div', { class: 'ep-actions' },
          playButton(ep, 'is-large'),
          isNative && downloadButton(ep),
          h('button', { type: 'button', class: 'vk-btn', onclick: () => void share(ep) }, icon('share'), 'Partager'),
        ),
      ),
      h('article', { class: 'ep-text' },
        h('h2', { class: 'vk-label', text: "Texte de l'épisode" }),
        ...(text.length ? text.map((p) => h('p', { text: p })) : [textPending ? spinner('Chargement du texte…') : h('p', { class: 'muted', text: 'Texte indisponible hors ligne.' })]),
      ),
      h('p', { class: 'ep-legal', text: 'Texte, pochette et voix générés par intelligence artificielle (Mistral AI). Des erreurs sont possibles.' }),
      h('button', { type: 'button', class: 'link-btn', onclick: () => openSheet(reportSheet(ep), 'Signaler cet épisode') }, icon('flag'), 'Signaler cet épisode'),
    );
  }

  if (local) draw(local, !local.description);
  else body.appendChild(spinner());

  if (!local || !local.description) {
    api.episode(local?.id || idOrSlug).then((ep) => {
      remember([ep]);
      if (page.isConnected) draw(ep, false);
    }).catch((error) => {
      if (!page.isConnected) return;
      if (local) draw(local, false);
      else {
        clear(body);
        const missing = error instanceof api.ApiError && error.status === 404;
        body.appendChild(notice(missing ? "Cet épisode n'existe plus." : error.message));
      }
    });
  }

  return page;
}

async function share(ep: Episode): Promise<void> {
  haptic('tap');
  if (await shareEpisode(ep) === 'copied') toast('Lien copié.');
}

/** Télécharger pour écouter hors ligne, ou supprimer le téléchargement. */
function downloadButton(ep: Episode): HTMLButtonElement {
  const button = h('button', { type: 'button', class: 'vk-btn' });
  let busy = false;

  const sync = (): void => {
    const saved = !!store.download(ep.id);
    clear(button);
    button.disabled = busy;
    append(button, icon(busy ? 'download' : saved ? 'check' : 'download'), busy ? 'Téléchargement…' : saved ? 'Téléchargé' : 'Télécharger');
    button.setAttribute('aria-label', saved ? 'Supprimer le téléchargement' : 'Télécharger pour écouter hors ligne');
  };

  button.addEventListener('click', async () => {
    if (busy) return;
    const saved = store.download(ep.id);
    if (saved) {
      await deleteDownload(saved);
      store.removeDownload(ep.id);
      toast('Téléchargement supprimé.');
      sync();
      return;
    }
    busy = true;
    sync();
    try {
      store.addDownload(await downloadEpisode(ep));
      api.trackEvent(ep.id, 'download_audio');
      haptic('success');
      toast('Épisode disponible hors ligne.');
    } catch {
      haptic('error');
      toast('Téléchargement impossible. Vérifiez votre connexion.');
    } finally {
      busy = false;
      sync();
    }
  });

  sync();
  return button;
}
