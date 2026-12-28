import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Choice, Input, Label, PickRow } from '../components/Form';
import { Sheet } from '../components/Shell';
import { Btn, Card, T } from '../components/ui';
import { ARTISTS, ROSTER, SONG_STATUSES, SongStatus, artistsIn, firstName } from '../lib/data';
import { fmtShort } from '../lib/dates';
import { newId, useStore } from '../lib/store';
import { useColors } from '../lib/theme';

/** Whole-number shares that add up to 100; the first writers take any remainder. */
function evenShares(n: number) {
  const base = Math.floor(100 / n);
  return Array.from({ length: n }, (_, i) => base + (i < 100 - base * n ? 1 : 0));
}

export default function NewSong() {
  const c = useColors();
  const { data, today, mutate, isManager, backend } = useStore();
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [writers, setWriters] = useState<string[]>([]);
  const [session, setSession] = useState('');
  const [status, setStatus] = useState<SongStatus>('Idea');
  const [pickSession, setPickSession] = useState(false);
  const [error, setError] = useState('');

  if (!isManager) {
    return (
      <Sheet title="New song" fallback="/songs">
        <T mute>Only managers can add songs.</T>
      </Sheet>
    );
  }

  const shares = writers.length ? evenShares(writers.length) : [];
  const save = () => {
    if (!title.trim()) return setError('Give the song a title.');
    if (!writers.length) return setError('Pick who wrote it.');
    const id = newId();
    mutate('add song', (d) => {
      d.G.push({
        id,
        title: title.trim(),
        artist: artist.trim(),
        session,
        date: today,
        status,
        isrc: '—',
        iswc: '—',
        pub: writers.map((w, i) => ({ p: w, share: shares[i], pub: 'Own catalogue' })),
        master: [],
        versions: [],
        comments: [],
      });
    }, `${title.trim()} added`, true);
    router.replace(`/song/${id}`);
  };

  const sessions = data.S.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  return (
    <Sheet title="New song" fallback="/songs">
      <View>
        <Label>Title</Label>
        <Input
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setError('');
          }}
          placeholder="Song title"
          autoFocus
          accessibilityLabel="Title"
        />
      </View>
      <View style={{ gap: 8 }}>
        <Label>Artist</Label>
        <Input value={artist} onChangeText={setArtist} placeholder="Who it’s for, if anyone yet" accessibilityLabel="Artist" />
        <Choice value={artist} onChange={(k) => setArtist(artist === k ? '' : k)} options={artistsIn(data, backend ? [] : ARTISTS).map((a) => ({ key: a, label: a }))} />
      </View>
      <View style={{ gap: 8 }}>
        <Label>Written by</Label>
        {ROSTER.length ? (
          <Choice
            multi
            value={writers}
            onChange={(k) => {
              setError('');
              setWriters((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
            }}
            options={ROSTER.map((w) => ({ key: w.id, label: w.name }))}
          />
        ) : (
          <T mute size={13}>Add writers to the roster first.</T>
        )}
        {writers.length > 0 && (
          <T faint size={12}>
            Publishing split: {writers.map((w, i) => `${firstName(w)} ${shares[i]}%`).join(', ')}. You can change it on the song.
          </T>
        )}
      </View>
      <Card style={{ paddingVertical: 2 }}>
        <PickRow
          icon="mic-outline"
          label="From session"
          value={session}
          onChange={setSession}
          open={pickSession}
          onToggle={() => setPickSession((v) => !v)}
          options={sessions.map((s) => ({ key: s.id, label: `${s.artist || 'Writing session'} · ${s.city}, ${fmtShort(s.date)}` }))}
          last
        />
      </Card>
      <View style={{ gap: 8 }}>
        <Label>Status</Label>
        <Choice<SongStatus> value={status} onChange={setStatus} options={SONG_STATUSES.map((s) => ({ key: s, label: s }))} />
      </View>
      {!!error && <T size={13} style={{ color: c.bad }}>{error}</T>}
      <Btn primary large label="Add song" onPress={save} />
    </Sheet>
  );
}
