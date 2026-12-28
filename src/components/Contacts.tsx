import React from 'react';
import { Text, View } from 'react-native';
import { Contact, Data, Session, Song } from '../lib/data';
import { Tone, toneColors, useColors } from '../lib/theme';

/** The colour that marks each kind of contact. */
export const kindTone = (kind: string): Tone =>
  kind === 'Artist' ? 'ok' : kind === 'Producer' ? 'warn' : kind === 'Other' || !kind ? 'neutral' : 'acc';

/** A contact's initials in a circle, tinted by what they are. */
export function ContactBadge({ contact, size = 34 }: { contact: Pick<Contact, 'name' | 'kind'>; size?: number }) {
  const c = useColors();
  const { fg, bg } = toneColors(c, kindTone(contact.kind));
  const initials = contact.name.split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: fg, fontWeight: '700', fontSize: size * 0.36 }}>{initials || '?'}</Text>
    </View>
  );
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Sessions a person outside the roster took part in, as a collaborator or as the artist. Newest first. */
export const sessionsWith = (d: Data, name: string): Session[] =>
  d.S.filter((s) => same(s.artist, name) || s.ext.some((x) => same(x, name))).sort((a, b) => b.date.localeCompare(a.date));

/** Songs for an artist, or with this person in the split or master. */
export const songsWith = (d: Data, name: string): Song[] =>
  d.G.filter((g) => same(g.artist, name) || g.pub.some((p) => same(p.p, name)) || g.master.some((m) => same(m.p, name)));

/**
 * Renames everywhere sessions, songs and tasks name someone, so a contact keeps its links after
 * a new spelling. Writers on the roster are named by id and aren't touched.
 */
export function renameEverywhere(d: Data, from: string, to: string) {
  if (!from.trim() || from === to) return;
  const swap = (v: string) => (same(v, from) ? to : v);
  for (const s of d.S) {
    s.artist = swap(s.artist);
    s.ext = s.ext.map(swap);
  }
  for (const g of d.G) {
    g.artist = swap(g.artist);
    g.pub.forEach((p) => (p.p = swap(p.p)));
    g.master.forEach((m) => (m.p = swap(m.p)));
  }
  for (const t of d.T) if (t.l.a) t.l.a = swap(t.l.a);
}

/**
 * People named on sessions and songs who aren't on the roster and aren't saved as contacts yet,
 * with what they were (artist or collaborator) and how often. The most frequent first.
 */
export function unsavedNames(d: Data, rosterNames: Set<string>) {
  const found = new Map<string, { name: string; kind: string; n: number }>();
  const known = new Set(d.C.map((x) => x.name.toLowerCase()));
  const note = (name: string, kind: string) => {
    const k = name.trim().toLowerCase();
    if (!k || known.has(k) || rosterNames.has(k)) return;
    const cur = found.get(k);
    if (cur) cur.n++;
    else found.set(k, { name: name.trim(), kind, n: 1 });
  };
  d.S.forEach((s) => {
    note(s.artist, 'Artist');
    s.ext.forEach((x) => note(x, 'Writer / Producer'));
  });
  d.G.forEach((g) => note(g.artist, 'Artist'));
  return [...found.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'nb'));
}
