/* Feuille « Signaler cet épisode » : motif, commentaire facultatif, envoi à l'équipe. */
import * as api from '../lib/api';
import { haptic } from '../lib/native';
import { cleanTitle } from '../lib/text';
import type { Episode } from '../lib/types';
import { closeSheet } from '../router';
import { h, toast } from './dom';

const MAX_DETAILS = 1000;
/** Délai minimal imposé par l'anti-spam de l'API entre le jeton et l'envoi. */
const MIN_DELAY_MS = 3500;

export function reportSheet(ep: Episode): HTMLElement {
  const openedAt = Date.now();
  // Jeton demandé dès l'ouverture : il doit avoir quelques secondes à l'envoi.
  const token = api.reportChallenge();
  token.catch(() => undefined);

  const details = h('textarea', { class: 'field', rows: 3, maxlength: MAX_DETAILS, placeholder: 'Précisez si besoin (facultatif)', 'aria-label': 'Commentaire' });
  const error = h('p', { class: 'form-error', role: 'alert' });
  const submit = h('button', { type: 'submit', class: 'vk-btn vk-btn-signal', text: 'Envoyer le signalement' });

  const form = h('form', { class: 'sheet-form', novalidate: true },
    h('h2', { class: 'sheet-title', text: 'Signaler cet épisode' }),
    h('p', { class: 'muted', text: `« ${cleanTitle(ep.title)} » — dites-nous ce qui pose problème. L'équipe examine chaque signalement.` }),
    h('fieldset', { class: 'choices' },
      h('legend', { class: 'vk-sr', text: 'Motif' }),
      ...api.REPORT_REASONS.map(([value, label], i) => h('label', { class: 'choice' },
        h('input', { type: 'radio', name: 'reason', value, checked: i === 0 }),
        h('span', { text: label }),
      )),
    ),
    details,
    error,
    h('div', { class: 'sheet-actions' },
      h('button', { type: 'button', class: 'vk-btn', onclick: closeSheet, text: 'Annuler' }),
      submit,
    ),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const reason = (form.querySelector('input[name="reason"]:checked') as HTMLInputElement | null)?.value || 'autre';
    submit.disabled = true;
    submit.textContent = 'Envoi…';
    error.textContent = '';
    try {
      const captcha = await token;
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, MIN_DELAY_MS - (Date.now() - openedAt))));
      const message = await api.report(ep.id, reason, details.value.trim(), captcha);
      haptic('success');
      closeSheet();
      toast(message);
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : "L'envoi a échoué.";
      submit.disabled = false;
      submit.textContent = 'Envoyer le signalement';
    }
  });

  return form;
}
