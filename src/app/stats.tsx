import { Stack, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, DimensionValue, Easing, StyleProp, View, ViewStyle } from 'react-native';
import { MOTION } from '../components/motion';
import { Card, CardTitle, Columns, Empty, Kpi, KpiRow, Screen, T } from '../components/ui';
import { SONG_STATUSES, firstName, nameOf, tally as count } from '../lib/data';
import { isoOf } from '../lib/dates';
import { useLayout } from '../lib/layout';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';

/** A bar that grows to its value when it first shows (web only): `pct` of the width, or `px` tall. */
function GrowBar({ pct, px, delay = 0, style }: { pct?: number; px?: number; delay?: number; style: StyleProp<ViewStyle> }) {
  const [t] = useState(() => new Animated.Value(MOTION ? 0 : 1));
  useEffect(() => {
    if (MOTION) Animated.timing(t, { toValue: 1, duration: 750, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [t, delay]);
  const size =
    pct !== undefined
      ? { width: t.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${pct}%`] }) as unknown as DimensionValue }
      : { height: t.interpolate({ inputRange: [0, 1], outputRange: [0, px ?? 0] }) };
  return <Animated.View style={[style, size]} />;
}

function Bars({ rows }: { rows: [string, number][] }) {
  const c = useColors();
  if (!rows.length) return <Empty text="No data yet." />;
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return (
    <View style={{ gap: 9 }}>
      {rows.map(([k, v], i) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T size={13} style={{ width: 96 }} numberOfLines={1}>{k}</T>
          <View style={{ flex: 1, height: 12, backgroundColor: c.sunk, borderRadius: 4, overflow: 'hidden' }}>
            <GrowBar pct={(v / max) * 100} delay={150 + i * 60} style={{ height: 12, backgroundColor: c.acc, borderRadius: 4 }} />
          </View>
          <T bold size={13} style={{ width: 24, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{v}</T>
        </View>
      ))}
    </View>
  );
}

export default function Stats() {
  const c = useColors();
  const { sessions, songs, today, isManager, me } = useStore();
  const { split: wide } = useLayout();
  const t = new Date(today + 'T12:00:00');
  const months = Array.from({ length: 8 }, (_, i) => isoOf(new Date(t.getFullYear(), t.getMonth() - 5 + i, 1)).slice(0, 7));
  const perMonth = months.map((m) => sessions.filter((s) => s.date.startsWith(m)).length);
  const max = Math.max(...perMonth, 1);
  const done = sessions.filter((s) => s.date < today).length;
  const cuts = songs.filter((g) => g.status === 'Cut' || g.status === 'Released').length;
  const thisMonth = today.slice(0, 7);

  const perMonthCard = (
    <Card>
      <CardTitle title="Sessions per month" />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 150 }}>
        {months.map((m, i) => {
          const future = m > thisMonth;
          return (
            <View key={m} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <T bold size={12}>{perMonth[i]}</T>
              <GrowBar
                px={Math.max(2, (perMonth[i] / max) * 100)}
                delay={150 + i * 60}
                style={{
                  width: '100%',
                  maxWidth: 30,
                  borderRadius: 5,
                  backgroundColor: future ? c.accSoft : c.acc,
                  borderWidth: future ? 1 : 0,
                  borderStyle: 'dashed',
                  borderColor: c.acc,
                }}
              />
              <T mute size={11}>{new Date(m + '-01T12:00:00').toLocaleDateString('en-GB', { month: 'short' })}</T>
            </View>
          );
        })}
      </View>
      <T mute size={12} style={{ marginTop: 8 }}>Lighter bars are booked sessions that haven’t happened yet.</T>
    </Card>
  );
  const pipelineCard = (
    <Card>
      <CardTitle title="Song pipeline" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {SONG_STATUSES.map((st) => (
          <View key={st} style={{ width: '31.5%', backgroundColor: c.sunk, borderRadius: 9, padding: 10, alignItems: 'center' }}>
            <T bold size={20}>{songs.filter((g) => g.status === st).length}</T>
            <T mute size={11}>{st}</T>
          </View>
        ))}
      </View>
    </Card>
  );
  const countryCard = (
    <Card>
      <CardTitle title="Sessions per country" />
      <Bars rows={count(sessions.map((s) => s.country))} />
    </Card>
  );
  const perWriterCard = (
    <Card>
      <CardTitle title={isManager ? 'Sessions per writer' : 'Most frequent collaborators'} />
      <Bars
        rows={
          isManager
            ? count(sessions.flatMap((s) => s.w.map(firstName)))
            : count(sessions.flatMap((s) => s.w.filter((x) => x !== me).map(nameOf).concat(s.ext)))
        }
      />
    </Card>
  );
  const perArtistCard = (
    <Card>
      <CardTitle title="Sessions per artist" />
      <Bars rows={count(sessions.map((s) => s.artist))} />
    </Card>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Stats' }} />
      <Screen>
        <T mute>Based on everything logged in Roster.</T>
        <KpiRow>
          <Kpi icon="mic" n={sessions.length} label="Sessions logged" onPress={() => router.navigate({ pathname: '/sessions', params: { filter: 'all' } })} />
          <Kpi icon="musical-notes" tone="hold" n={songs.length} label="Songs written" onPress={() => router.navigate('/songs')} />
          <Kpi icon="disc" tone="ok" n={cuts} label="Cuts & releases" />
          <Kpi icon="trending-up" tone="warn" n={`${Math.round((cuts / Math.max(done, 1)) * 100)}%`} label="Cut rate per session" />
        </KpiRow>
        {wide && <Columns left={[perMonthCard, pipelineCard]} right={[countryCard, perWriterCard, perArtistCard]} />}
        {!wide && perMonthCard}
        {!wide && pipelineCard}
        {!wide && countryCard}
        {!wide && perWriterCard}
        {!wide && perArtistCard}
      </Screen>
    </>
  );
}
