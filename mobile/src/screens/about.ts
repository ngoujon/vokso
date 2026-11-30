/* Page « À propos » : fonctionnement, confidentialité, contact, données locales. */
import { player, store } from '../app';
import { ORIGIN } from '../lib/api';
import { appVersion, deleteDownload, openExternal } from '../lib/native';
import { pageHeader } from '../ui/components';
import { h, icon, toast } from '../ui/dom';

export function aboutPage(): HTMLElement {
  const version = h('span', { class: 'vk-label' });
  appVersion().then((v) => { version.textContent = `Version ${v}`; }).catch(() => undefined);

  const link = (label: string, path: string): HTMLElement =>
    h('button', { type: 'button', class: 'menu-item', onclick: () => openExternal(ORIGIN + path) }, label, icon('next'));

  const erase = h('button', { type: 'button', class: 'menu-item is-danger', text: 'Effacer mes données sur cet appareil' });
  let armed = false;
  erase.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      erase.textContent = 'Toucher encore pour confirmer';
      window.setTimeout(() => { armed = false; erase.textContent = 'Effacer mes données sur cet appareil'; }, 4000);
      return;
    }
    player.reset();
    await Promise.all(store.downloads().map(deleteDownload));
    store.clear();
    armed = false;
    erase.textContent = 'Effacer mes données sur cet appareil';
    toast('Données effacées.');
  });

  return h('section', { class: 'page' },
    pageHeader('À propos'),
    h('div', { class: 'page-body about' },
      h('h1', { class: 'display', text: 'Vokso' }),
      h('p', { text: "Un sujet en une phrase, un podcast complet en retour : le texte, la pochette et la voix sont générés par intelligence artificielle, sur une infrastructure européenne." }),
      h('ol', { class: 'how' },
        h('li', {}, h('strong', { text: 'Vous donnez le sujet' }), 'Une phrase écrite ou un message vocal suffit.'),
        h('li', {}, h('strong', { text: "Vokso produit l'épisode" }), 'Texte vérifié par une recherche web, pochette illustrée et voix de synthèse.'),
        h('li', {}, h('strong', { text: 'Vous écoutez et partagez' }), "L'épisode rejoint la discothèque publique, avec sa propre page."),
      ),
      h('h2', { class: 'vk-label', text: 'Vos données' }),
      h('p', { class: 'muted', text: "Aucun compte, aucune publicité, aucun pistage : seul le nombre d'écoutes est compté, de façon anonyme. Votre bibliothèque reste sur cet appareil. Le sujet envoyé (texte ou message vocal) sert uniquement à fabriquer l'épisode, qui devient public. Les contenus sont générés par IA et peuvent contenir des erreurs." }),
      h('div', { class: 'menu' },
        link('Politique de confidentialité', '/app/politique-de-confidentialite'),
        link('Comment ça marche ?', '/comment-ca-marche'),
        link('Nous contacter', '/app/contact'),
        erase,
      ),
      h('p', { class: 'about-foot' }, version, h('span', { class: 'vk-label', text: 'Texte, image et voix : Mistral AI · Hébergé en Europe' })),
    ),
  );
}
