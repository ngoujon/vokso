/* Petites briques d'interface : création d'éléments, icônes, message bref. */

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/**
 * Crée un élément. `class`, `text`, les écouteurs (`onclick`…) et tout autre
 * attribut ; un attribut à false, null ou undefined est ignoré. Le texte
 * passe toujours par textContent : aucune donnée de l'API n'est interprétée
 * comme du HTML.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') node.className = String(value);
    else if (key === 'text') node.textContent = String(value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value as EventListener);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  append(node, ...children);
  return node;
}

export function append(parent: Node, ...children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
}

export function clear(node: Element): void {
  node.textContent = '';
}

const stroke = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const fill = (d: string) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;

// Dessins fixes de l'app (jamais de contenu venu du réseau).
const ICONS = {
  play: fill('<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/>'),
  pause: fill('<rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/>'),
  stop: fill('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
  listen: stroke('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.5" y="13.5" width="4.5" height="7" rx="1.5"/><rect x="17" y="13.5" width="4.5" height="7" rx="1.5"/>'),
  create: stroke('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>'),
  catalog: stroke('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3a9 9 0 0 1 9 9"/>'),
  library: stroke('<path d="M5 4v16M10 4v16"/><rect x="14" y="4" width="5.5" height="16" rx="1" transform="rotate(-8 16.75 12)"/>'),
  search: stroke('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  share: stroke('<path d="M12 15V3"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  download: stroke('<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>'),
  check: stroke('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  trash: stroke('<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>'),
  back: stroke('<path d="m15 5-7 7 7 7"/>'),
  down: stroke('<path d="m5 9 7 7 7-7"/>'),
  next: stroke('<path d="m9 5 7 7-7 7"/>'),
  info: stroke('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><path d="M12 7.5v.5"/>'),
  flag: stroke('<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>'),
  mic: fill('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 17.5V21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  back15: stroke('<path d="M4 5v5h5"/><path d="M4.6 14a8 8 0 1 0 1.6-7.4L4 10"/>'),
  forward30: stroke('<path d="M20 5v5h-5"/><path d="M19.4 14a8 8 0 1 1-1.6-7.4L20 10"/>'),
  offline: stroke('<path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 13a10 10 0 0 1 4-2.6"/><path d="M19 13a10 10 0 0 0-4.5-2.8"/><path d="M12 20h.01"/>'),
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, className = ''): HTMLSpanElement {
  const span = h('span', { class: `ico ${className}`.trim(), 'aria-hidden': 'true' });
  span.innerHTML = ICONS[name];
  return span;
}

/** Bouton rond ou carré ne contenant qu'une icône. */
export function iconButton(name: IconName, label: string, onclick: (event: Event) => void, className = 'icon-btn'): HTMLButtonElement {
  return h('button', { type: 'button', class: className, 'aria-label': label, onclick }, icon(name));
}

let toastTimer = 0;

/** Message bref en bas de l'écran, annoncé aux lecteurs d'écran. */
export function toast(message: string): void {
  let node = document.getElementById('toast');
  if (!node) {
    node = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node!.classList.remove('is-visible'), 3200);
}
