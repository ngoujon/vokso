/*
 * Navigation de l'app : un historique à niveaux, pour que le bouton retour
 * d'Android et le geste retour d'iOS ferment d'abord la feuille ouverte, puis
 * la page, avant de quitter l'app.
 *
 * Niveau 0 : les onglets (remplacés sans empiler). Chaque page ou feuille
 * ouverte ajoute un niveau.
 */
import { h } from './ui/dom';

type Render = (route: string) => void;

let depth = 0;
let current = '';
let render: Render = () => undefined;
const sheets: Array<{ depth: number; node: HTMLElement; restoreFocus: Element | null }> = [];

const routeFromHash = (): string => decodeURI(location.hash.replace(/^#\/?/, ''));

function show(route: string): void {
  current = route;
  render(route);
}

export function startRouter(initial: string, onRoute: Render): void {
  render = onRoute;
  history.replaceState({ d: 0 }, '', `#/${initial}`);
  show(initial);
  window.addEventListener('popstate', (event) => {
    depth = (event.state && event.state.d) || 0;
    while (sheets.length && sheets[sheets.length - 1].depth > depth) removeSheet();
    const route = routeFromHash();
    if (route !== current) show(route);
  });
}

/** Ouvre une page par-dessus l'écran courant. */
export function push(route: string): void {
  if (route === current) return;
  depth++;
  history.pushState({ d: depth }, '', `#/${route}`);
  show(route);
}

/** Change d'écran sans ajouter de niveau (onglets). */
export function replace(route: string): void {
  history.replaceState({ d: depth }, '', `#/${route}`);
  show(route);
}

/** Revient d'un niveau ; false s'il n'y a plus rien à fermer. */
export function back(): boolean {
  if (depth === 0) return false;
  history.back();
  return true;
}

export const isRoot = (): boolean => depth === 0;

function removeSheet(): void {
  const sheet = sheets.pop();
  if (!sheet) return;
  sheet.node.classList.remove('is-open');
  window.setTimeout(() => sheet.node.remove(), 260);
  if (sheet.restoreFocus instanceof HTMLElement) sheet.restoreFocus.focus({ preventScroll: true });
}

/** Feuille modale montée du bas de l'écran (lecteur, signalement). */
export function openSheet(content: HTMLElement, label: string): void {
  depth++;
  history.pushState({ d: depth }, '', location.hash);
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }, content);
  const node = h('div', { class: 'sheet-backdrop', onclick: (event: Event) => { if (event.target === node) closeSheet(); } }, panel);
  sheets.push({ depth, node, restoreFocus: document.activeElement });
  document.body.appendChild(node);
  requestAnimationFrame(() => node.classList.add('is-open'));
  panel.focus({ preventScroll: true });
}

export function closeSheet(): void {
  if (sheets.length) history.back();
}

/** Remplace la feuille ouverte par une page (« Voir l'épisode » depuis le lecteur). */
export function openFromSheet(route: string): void {
  if (!sheets.length) { push(route); return; }
  removeSheet();
  history.replaceState({ d: depth }, '', `#/${route}`);
  show(route);
}
