/*
 * Vokso — application mobile (Android, iPhone, iPad, Mac). L'interface est
 * embarquée dans l'app ; seules les données viennent de https://vokso.fr/api.
 */
import { nav, network, player, store, type Tab } from './app';
import * as api from './lib/api';
import { exitApp, onBackButton, onLinkOpened, onResume, watchKeyboard, watchNetwork } from './lib/native';
import { episodeIdFromLink } from './lib/text';
import * as router from './router';
import { aboutPage } from './screens/about';
import { createCatalog } from './screens/catalog';
import { createStudio } from './screens/create';
import { episodePage } from './screens/episode';
import { createHome } from './screens/home';
import { createLibrary } from './screens/library';
import { syncPlayButtons } from './ui/components';
import { h, icon, type IconName } from './ui/dom';
import { createMiniPlayer } from './ui/playerUi';

interface Screen { el: HTMLElement; show(param?: string): void }

const TABS: Array<[Tab, string, IconName, () => Screen]> = [
  ['ecouter', 'Écouter', 'listen', createHome],
  ['creer', 'Créer', 'create', createStudio],
  ['discotheque', 'Discothèque', 'catalog', createCatalog],
  ['bibliotheque', 'Bibliothèque', 'library', createLibrary],
];
const isTab = (name: string): name is Tab => TABS.some(([tab]) => tab === name);

const screens = new Map<Tab, Screen>();
const tabsView = h('div', { class: 'tabs-view' });
const pageView = h('div', { class: 'page-view', hidden: true });
const offlineBar = h('p', { class: 'offline-bar', role: 'status', hidden: true }, icon('offline'), 'Pas de connexion');
const tabButtons = new Map<Tab, HTMLButtonElement>();
const tabBar = h('nav', { class: 'tabbar', 'aria-label': 'Navigation principale' }, ...TABS.map(([tab, label, iconName]) => {
  const button = h('button', { type: 'button', class: 'tabbar-item', onclick: () => nav.tab(tab) }, icon(iconName), h('span', { text: label }));
  tabButtons.set(tab, button);
  return button;
}));
let currentTab: Tab = 'ecouter';

/** Les onglets sont créés au premier affichage puis gardés : défilement et saisie sont conservés. */
function screen(tab: Tab): Screen {
  let found = screens.get(tab);
  if (!found) {
    found = TABS.find(([name]) => name === tab)![3]();
    found.el.hidden = true;
    screens.set(tab, found);
    tabsView.appendChild(found.el);
  }
  return found;
}

function showTab(tab: Tab, param?: string): void {
  currentTab = tab;
  const active = screen(tab);
  screens.forEach((s) => { s.el.hidden = s !== active; });
  tabButtons.forEach((button, name) => {
    if (name === tab) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  active.show(param);
}

function render(route: string): void {
  const [name, ...rest] = route.split('/');
  const param = rest.join('/');
  pageView.textContent = '';
  if (isTab(name)) {
    pageView.hidden = true;
    document.body.classList.remove('has-page');
    showTab(name, param ? decodeURIComponent(param) : undefined);
    return;
  }
  pageView.appendChild(name === 'episode' && param ? episodePage(param) : aboutPage());
  pageView.hidden = false;
  document.body.classList.add('has-page');
  syncPlayButtons();
}

nav.open = (route) => router.push(route);
nav.back = () => { router.back(); };
nav.tab = (tab, param) => {
  // Onglet déjà affiché : un nouvel appui remonte en haut de la liste.
  if (tab === currentTab && param === undefined && router.isRoot()) {
    screen(tab).el.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  router.replace(param ? `${tab}/${encodeURIComponent(param)}` : tab);
};

document.body.append(
  h('div', { class: 'shell' }, offlineBar, h('div', { class: 'stage' }, tabsView, pageView), createMiniPlayer(), tabBar),
);

player.subscribe(syncPlayButtons);
router.startRouter('ecouter', render);

// Création lancée avant la fermeture de l'app : l'onglet Créer reprend le suivi tout de suite.
if (store.pendingJob()) screen('creer');
// Dernier épisode écouté, prêt à reprendre là où il s'était arrêté.
const [last] = store.recents();
if (last) player.restore(last);

watchNetwork((online) => {
  const back = online && !network.online;
  network.online = online;
  offlineBar.hidden = online;
  if (back && router.isRoot()) screen(currentTab).show();
});
watchKeyboard((open) => document.body.classList.toggle('has-keyboard', open));
onResume(() => { if (router.isRoot()) screen(currentTab).show(); });
onBackButton(() => {
  if (router.back()) return;
  if (currentTab !== 'ecouter') nav.tab('ecouter'); else exitApp();
});
// Lien https://vokso.fr/podcast/… ouvert dans l'app.
onLinkOpened((url) => {
  const id = url.startsWith(api.ORIGIN) ? episodeIdFromLink(url) : null;
  if (id) nav.open(`episode/${id}`);
});
