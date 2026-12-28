import { Linking, Platform } from 'react-native';

/*
 * Links typed into comments, task details, notes and profiles: finding them in text, opening
 * them (a new tab on the web), and a short label for showing one.
 */

const URL_RE = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;
// Punctuation that ends a sentence rather than the address: "see dropbox.com/x." or "(link)".
const TRAILING = /[.,;:!?)\]}'"»]+$/;

export type Piece = { text: string; url?: string };

/** Splits text into plain runs and links, in order. */
export function splitLinks(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const raw = m[0];
    const tail = raw.match(TRAILING)?.[0] ?? '';
    const link = raw.slice(0, raw.length - tail.length);
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: link, url: link.toLowerCase().startsWith('www.') ? `https://${link}` : link });
    last = at + link.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** The links in some text, one per line or anywhere in it. */
export const linksIn = (text: string) => splitLinks(text).flatMap((p) => (p.url ? [p.url] : []));

/** Opens a link: a new browser tab on the web, the right app or Safari on a phone. */
export function openLink(url: string) {
  // A mail link opens the mail app; in a new tab it would leave an empty tab behind.
  if (Platform.OS === 'web' && url.startsWith('mailto:')) window.location.href = url;
  else if (Platform.OS === 'web') window.open(url, '_blank', 'noopener,noreferrer');
  else void Linking.openURL(url).catch(() => {});
}

/** "open.spotify.com/artist/…" for a long address: no scheme, and the path cut short. */
export function shortLink(url: string, max = 48) {
  const bare = url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  return bare.length > max ? `${bare.slice(0, max - 1)}…` : bare;
}

/** Where a link points, by name when it's a service people use for audio. */
export function linkSource(url: string) {
  const host = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./i, '').toLowerCase();
  const known: [string, string][] = [
    ['dropbox.com', 'Dropbox'],
    ['drive.google.com', 'Google Drive'],
    ['soundcloud.com', 'SoundCloud'],
    ['wetransfer.com', 'WeTransfer'],
    ['we.tl', 'WeTransfer'],
    ['disco.ac', 'DISCO'],
    ['spotify.com', 'Spotify'],
    ['icloud.com', 'iCloud'],
    ['box.com', 'Box'],
    ['onedrive.live.com', 'OneDrive'],
    ['1drv.ms', 'OneDrive'],
  ];
  return known.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1] ?? host;
}
