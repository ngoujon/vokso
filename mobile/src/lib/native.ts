/*
 * Fonctions natives (Capacitor) : partage, vibrations, réseau, fichiers hors
 * ligne, bouton retour… Dans un navigateur (développement), chaque fonction
 * se replie sur l'équivalent web ou ne fait rien.
 */
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { FileTransfer } from '@capacitor/file-transfer';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Keyboard } from '@capacitor/keyboard';
import { Network } from '@capacitor/network';
import { Share } from '@capacitor/share';
import { ORIGIN, audioUrl, imageUrl } from './api';
import { cleanTitle, episodePath } from './text';
import type { Download, Episode } from './types';

export const isNative = Capacitor.isNativePlatform();
const ignore = () => undefined;

export function haptic(kind: 'tap' | 'success' | 'error'): void {
  if (!isNative) return;
  if (kind === 'tap') Haptics.impact({ style: ImpactStyle.Light }).catch(ignore);
  else Haptics.notification({ type: kind === 'success' ? NotificationType.Success : NotificationType.Error }).catch(ignore);
}

/** Lien public de l'épisode, partagé par la feuille de partage du téléphone. */
export async function shareEpisode(ep: Episode): Promise<'shared' | 'copied' | 'none'> {
  const url = ORIGIN + episodePath(ep);
  const title = cleanTitle(ep.title);
  try {
    if (isNative || (await Share.canShare()).value) {
      await Share.share({ title, text: `${title} — un podcast Vokso`, url, dialogTitle: "Partager l'épisode" });
      return 'shared';
    }
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'none'; // partage annulé
  }
}

/** Page web affichée par-dessus l'app (politique de confidentialité, contact). */
export function openExternal(url: string): void {
  if (isNative) Browser.open({ url }).catch(ignore);
  else window.open(url, '_blank', 'noopener');
}

/** Bouton retour d'Android. */
export function onBackButton(fn: () => void): void {
  if (isNative) App.addListener('backButton', fn).catch(ignore);
}

export function exitApp(): void {
  if (isNative) App.exitApp().catch(ignore);
}

/** Retour de l'app au premier plan. */
export function onResume(fn: () => void): void {
  if (isNative) App.addListener('resume', fn).catch(ignore);
  else document.addEventListener('visibilitychange', () => { if (!document.hidden) fn(); });
}

/** Lien vokso.fr ouvert dans l'app. */
export function onLinkOpened(fn: (url: string) => void): void {
  if (!isNative) return;
  App.addListener('appUrlOpen', (event) => fn(event.url)).catch(ignore);
  App.getLaunchUrl().then((launch) => { if (launch?.url) fn(launch.url); }).catch(ignore);
}

export function watchNetwork(fn: (online: boolean) => void): void {
  Network.getStatus().then((status) => fn(status.connected)).catch(ignore);
  Network.addListener('networkStatusChange', (status) => fn(status.connected)).catch(ignore);
}

/** Clavier ouvert ou fermé : la barre d'onglets se cache pendant la saisie. */
export function watchKeyboard(fn: (open: boolean) => void): void {
  if (!isNative) return;
  Keyboard.addListener('keyboardWillShow', () => fn(true)).catch(ignore);
  Keyboard.addListener('keyboardWillHide', () => fn(false)).catch(ignore);
}

export async function appVersion(): Promise<string> {
  if (!isNative) return 'web';
  const info = await App.getInfo();
  return `${info.version} (${info.build})`;
}

// ---- Épisodes hors ligne -----------------------------------------------------
// Fichiers rangés dans le dossier privé de l'app. On mémorise des chemins
// relatifs : le chemin absolu du dossier change à chaque mise à jour sur iOS.
const FOLDER = 'episodes';
const directory = Directory.Data;

const extension = (file: string, fallback: string): string => (/\.([a-z0-9]{2,5})$/i.exec(file)?.[1] || fallback).toLowerCase();

async function fetchFile(url: string, path: string): Promise<void> {
  const { uri } = await Filesystem.getUri({ directory, path });
  await FileTransfer.downloadFile({ url, path: uri });
}

export async function downloadEpisode(ep: Episode): Promise<Download> {
  await Filesystem.mkdir({ directory, path: FOLDER, recursive: true }).catch(ignore); // déjà créé
  const id = ep.id.replace(/[^A-Za-z0-9_-]/g, '_');
  const download: Download = {
    episode: ep,
    audio: `${FOLDER}/${id}.${extension(ep.audio_url, 'mp3')}`,
    cover: `${FOLDER}/${id}.${extension(ep.image_url, 'webp')}`,
  };
  try {
    await fetchFile(audioUrl(ep.audio_url), download.audio);
    await fetchFile(imageUrl(ep.image_url), download.cover);
  } catch (error) {
    await deleteDownload(download);
    throw error;
  }
  return download;
}

export async function deleteDownload(download: Download): Promise<void> {
  await Promise.all([download.audio, download.cover].map((path) => Filesystem.deleteFile({ directory, path }).catch(ignore)));
}

/** Adresse lisible par le lecteur ou une image pour un fichier téléchargé. */
export async function localFileUrl(path: string): Promise<string> {
  const { uri } = await Filesystem.getUri({ directory, path });
  return Capacitor.convertFileSrc(uri);
}
