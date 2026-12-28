import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HoverBg, hoverOf, transition } from '../../components/motion';
import { AvatarStack, Card, Empty, Grid, HeaderButton, ListRow, Pill, PressCard, Screen, Seg, Segmented, T } from '../../components/ui';
import { SONG_STATUSES, Song, SongStatus, songTone, splitColors, writerById } from '../../lib/data';
import { fmt, fmtShort } from '../../lib/dates';
import { useLayout } from '../../lib/layout';
import { useStore } from '../../lib/store';
import { toneColors, useColors } from '../../lib/theme';

type Key = 'All' | SongStatus;
type View_ = 'list' | 'cards';
type SortKey = 'artist' | 'title' | 'release';

/** The list or the cards, kept while you move around the app. */
let lastView: View_ = 'list';

const releaseText = (g: Song) => (g.releaseDate ? fmt(g.releaseDate, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const splitTotal = (g: Song) => g.pub.reduce((a, p) => a + p.share, 0);

/** Newest release first; songs without a release date after them, newest written first. */
const byRelease = (a: Song, b: Song) =>
  (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || b.date.localeCompare(a.date);
const SORTS: Record<SortKey, (a: Song, b: Song) => number> = {
  artist: (a, b) => (a.artist || '\uffff').localeCompare(b.artist || '\uffff', 'nb', { sensitivity: 'base' }) || a.title.localeCompare(b.title, 'nb'),
  title: (a, b) => a.title.localeCompare(b.title, 'nb', { sensitivity: 'base' }),
  release: byRelease,
};

/** Desktop: every song as one line, like a spreadsheet. Click a column name to sort by it. */
function ReleaseTable({ list }: { list: Song[] }) {
  const c = useColors();
  const { isManager, me } = useStore();
  const [sort, setSort] = useState<SortKey>('release');
  const [desc, setDesc] = useState(false);
  const rows = list.slice().sort(SORTS[sort]);
  if (desc) rows.reverse();
  const head = (key: SortKey | null, label: string, flex: number, align: 'left' | 'right' = 'left') => {
    const on = key === sort;
    const text = (
      <Text style={{ fontSize: 12, fontWeight: '700', color: on ? c.acc : c.mute, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: align }}>
        {label}
        {on ? (desc ? ' ↑' : ' ↓') : ''}
      </Text>
    );
    if (!key) return <View key={label} style={{ flex }}>{text}</View>;
    return (
      <Pressable
        key={label}
        onPress={() => (on ? setDesc((d) => !d) : (setSort(key), setDesc(false)))}
        accessibilityRole="button"
        accessibilityLabel={`Sort by ${label}`}
        style={{ flex }}
      >
        {text}
      </Pressable>
    );
  };
  return (
    <Card style={{ paddingVertical: 0, paddingHorizontal: 0, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingVertical: 11, backgroundColor: c.sunk, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }}>
        {head('artist', 'Artist', 2.2)}
        {head('title', 'Song title', 2.6)}
        {head('release', 'Release date', 1.6)}
        {head(null, 'Status', 1.2)}
        {head(null, isManager ? 'Splits' : 'Your share', 1)}
        {head(null, 'ISRC', 1.6)}
      </View>
      {rows.map((g, i) => {
        const total = splitTotal(g);
        const mine = g.pub.find((p) => p.p === me)?.share;
        return (
          <Pressable
            key={g.id}
            onPress={() => router.push(`/song/${g.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`${g.artist || 'No artist'}, ${g.title}, ${g.releaseDate ? `released ${releaseText(g)}` : 'no release date'}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
              paddingHorizontal: 18,
              paddingVertical: 11,
              borderBottomWidth: i === rows.length - 1 ? 0 : StyleSheet.hairlineWidth,
              borderBottomColor: c.line,
            }}
          >
            {(state) => (
              <>
                <HoverBg on={hoverOf(state)} />
                <T numberOfLines={1} style={{ flex: 2.2 }} mute={!g.artist}>{g.artist || 'No artist yet'}</T>
                <Text numberOfLines={1} style={[{ flex: 2.6, fontSize: 14, fontWeight: '600', color: hoverOf(state) ? c.acc : c.ink }, transition('color')]}>
                  {g.title}
                </Text>
                <T numberOfLines={1} style={{ flex: 1.6, fontVariant: ['tabular-nums'] }} mute={!g.releaseDate}>{releaseText(g)}</T>
                <View style={{ flex: 1.2 }}>
                  <Pill label={g.status} tone={songTone(g.status)} />
                </View>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  {isManager ? (
                    <>
                      <Ionicons name={total === 100 ? 'checkmark-circle' : 'alert-circle'} size={15} color={total === 100 ? c.ok : c.bad} />
                      <T size={13} bold style={{ color: total === 100 ? c.ok : c.bad, fontVariant: ['tabular-nums'] }}>{total}%</T>
                    </>
                  ) : (
                    <T size={13} bold style={{ fontVariant: ['tabular-nums'] }}>{mine !== undefined ? `${mine}%` : '—'}</T>
                  )}
                </View>
                <T numberOfLines={1} mute size={13} style={{ flex: 1.6, fontVariant: ['tabular-nums'] }}>{g.isrc && g.isrc !== '—' ? g.isrc : '—'}</T>
              </>
            )}
          </Pressable>
        );
      })}
    </Card>
  );
}

function SongRow({ g, last }: { g: Song; last: boolean }) {
  const c = useColors();
  const { isManager, me } = useStore();
  const tone = toneColors(c, songTone(g.status));
  const share = g.pub.find((p) => p.p === me)?.share;
  return (
    <ListRow last={last} onPress={() => router.push(`/song/${g.id}`)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="musical-notes" size={20} color={tone.fg} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <T bold size={16} numberOfLines={1}>{g.title}</T>
          <T mute size={13} numberOfLines={1}>
            {g.artist || 'No artist yet'} · {g.releaseDate ? `Release ${releaseText(g)}` : `Written ${fmtShort(g.date)}`}
            {!isManager && share !== undefined ? ` · your share ${share}%` : ''}
          </T>
          {g.awaitingFeedback && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="time-outline" size={13} color={c.warn} />
              <T size={12} style={{ color: c.warn, fontWeight: '600' }}>Awaiting feedback</T>
            </View>
          )}
        </View>
        <Pill label={g.status} tone={songTone(g.status)} />
      </View>
    </ListRow>
  );
}

/** A decorative waveform, the same for a song every time (drawn from its title). */
function Wave({ seed, color }: { seed: string; color: string }) {
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  const bars: number[] = [];
  for (let i = 0; i < 40; i++) {
    h = (h * 1103 + 12345) % 9973;
    const envelope = Math.sin((i / 39) * Math.PI) * 0.6 + 0.4;
    bars.push(Math.max(0.12, ((h % 100) / 100) * envelope));
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 34 }}>
      {bars.map((b, i) => (
        <View key={i} style={{ flex: 1, height: `${b * 100}%`, borderRadius: 2, backgroundColor: color, opacity: 0.5 }} />
      ))}
    </View>
  );
}

/** Desktop: a song as a card with its status, writers and publishing split at a glance. */
function SongCard({ g }: { g: Song }) {
  const c = useColors();
  const { isManager, me } = useStore();
  const tone = toneColors(c, songTone(g.status));
  const writers = g.pub.filter((p) => writerById(p.p)).map((p) => p.p);
  const share = g.pub.find((p) => p.p === me)?.share;
  const colors = splitColors(g.pub);
  return (
    <PressCard onPress={() => router.push(`/song/${g.id}`)} accessibilityLabel={`${g.title}, ${g.status}`} style={{ flex: 1, padding: 0, overflow: 'hidden' }}>
      <View style={{ backgroundColor: tone.bg, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="musical-notes" size={17} color={tone.fg} />
          </View>
          <Pill label={g.status} tone={songTone(g.status)} />
        </View>
        <Wave seed={g.title} color={tone.fg} />
      </View>
      <View style={{ padding: 16, gap: 10, flex: 1 }}>
        <View style={{ gap: 2 }}>
          <T bold size={17} numberOfLines={1}>{g.title}</T>
          <T mute size={13} numberOfLines={1}>{g.artist || 'No artist yet'} · {fmtShort(g.date)}</T>
        </View>
        <View style={{ flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: c.sunk }}>
          {g.pub.map((p, i) => (
            <View key={i} style={{ width: `${p.share}%`, backgroundColor: colors[i], borderLeftWidth: i ? 1.5 : 0, borderLeftColor: c.panel }} />
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AvatarStack ids={writers} size={24} />
          <T mute size={12} style={{ flex: 1 }} numberOfLines={1}>
            {!isManager && share !== undefined ? `Your share ${share}%` : `${g.versions.length} ${g.versions.length === 1 ? 'version' : 'versions'}`}
          </T>
          {g.awaitingFeedback && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="time-outline" size={13} color={c.warn} />
              <T size={12} style={{ color: c.warn, fontWeight: '600' }}>Awaiting feedback</T>
            </View>
          )}
        </View>
      </View>
    </PressCard>
  );
}

export default function Songs() {
  const { songs, isManager } = useStore();
  const { desktop, cols } = useLayout();
  const [key, setKey] = useState<Key>('All');
  const [view, setViewState] = useState<View_>(lastView);
  const setView = (v: View_) => {
    lastView = v;
    setViewState(v);
  };
  const list = songs.filter((g) => key === 'All' || g.status === key).sort(desktop && view === 'list' ? byRelease : (a, b) => b.date.localeCompare(a.date));
  const keys: Key[] = ['All', ...SONG_STATUSES];
  return (
    <Screen
      title="Songs"
      right={isManager ? <HeaderButton primary icon="add" label={desktop ? 'New song' : undefined} accessibilityLabel="New song" onPress={() => router.push('/new-song')} /> : undefined}
    >
      <View style={desktop ? { flexDirection: 'row', alignItems: 'flex-start', gap: 16 } : undefined}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Seg bleed={!desktop} value={key} onChange={setKey} options={keys.map((k) => ({ key: k, label: k, count: songs.filter((g) => k === 'All' || g.status === k).length }))} />
        </View>
        {desktop && (
          <View style={{ width: 180 }}>
            <Segmented<View_>
              value={view}
              onChange={setView}
              options={[
                { key: 'list', label: 'List' },
                { key: 'cards', label: 'Cards' },
              ]}
            />
          </View>
        )}
      </View>
      {desktop && list.length > 0 && view === 'list' ? (
        <ReleaseTable list={list} />
      ) : desktop && list.length > 0 ? (
        // Keyed by filter so the cards deal in again when it changes.
        <Grid key={key} cols={cols}>
          {list.map((g) => (
            <SongCard key={g.id} g={g} />
          ))}
        </Grid>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {list.length === 0 && <Empty text={songs.length ? 'No songs with this status.' : 'No songs yet. Add one with + above.'} />}
          {list.map((g, i) => (
            <SongRow key={g.id} g={g} last={i === list.length - 1} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
