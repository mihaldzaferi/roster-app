import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Avatar, Btn, Card, Grid, ListRow, PressCard, Screen, Section, T } from '../components/ui';
import { Writer } from '../lib/data';
import { fmtShort } from '../lib/dates';
import { useLayout } from '../lib/layout';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';

function WriterCard({ w }: { w: Writer }) {
  const c = useColors();
  const { data, today } = useStore();
  const ss = data.S.filter((s) => s.w.includes(w.id));
  const gs = data.G.filter((g) => g.pub.some((p) => p.p === w.id));
  const cuts = gs.filter((g) => g.status === 'Cut' || g.status === 'Released').length;
  const next = ss.filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <PressCard onPress={() => router.push(`/writer/${w.id}`)} accessibilityLabel={w.name} style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar id={w.id} size={48} />
        <View style={{ flex: 1 }}>
          <T bold size={16}>{w.name}</T>
          <T mute size={13}>{w.role} · {w.city}</T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginTop: 12, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line }}>
        {[[ss.length, 'Sessions'], [gs.length, 'Songs'], [cuts, 'Cuts']].map(([n, l]) => (
          <View key={String(l)} style={{ flex: 1, alignItems: 'center' }}>
            <T bold size={17}>{n}</T>
            <T mute size={11}>{l}</T>
          </View>
        ))}
      </View>
      <T mute size={13} style={{ marginTop: 8 }}>
        {next ? `Next: ${fmtShort(next.date)} · ${next.city}${next.artist ? ' · ' + next.artist : ''}` : 'No upcoming sessions'}
      </T>
    </PressCard>
  );
}

/** Writers taken off the roster, with a way back. */
function Archived({ list }: { list: Writer[] }) {
  const { mutate } = useStore();
  const restore = (w: Writer) =>
    mutate('restore writer', (d) => {
      const x = d.W.find((y) => y.id === w.id);
      if (x) delete x.archived;
    }, `${w.name} is back on the roster`, true);
  return (
    <Section small title="Archived" count={list.length}>
      <Card style={{ paddingVertical: 4 }}>
        {list.map((w, i) => (
          <ListRow key={w.id} last={i === list.length - 1} onPress={() => router.push(`/writer/${w.id}`)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ opacity: 0.55 }}>
                <Avatar id={w.id} size={34} />
              </View>
              <View style={{ flex: 1 }}>
                <T bold>{w.name}</T>
                <T mute size={12}>Off the roster · can’t sign in</T>
              </View>
              <Btn small label="Restore" onPress={() => restore(w)} />
            </View>
          </ListRow>
        ))}
      </Card>
    </Section>
  );
}

export default function Writers() {
  const { desktop, cols } = useLayout();
  // From the store, so the page updates when someone is added, archived or restored.
  const { data } = useStore();
  const roster = data.W.filter((w) => !w.archived);
  const archived = data.W.filter((w) => w.archived);
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T mute style={{ flex: 1 }}>{roster.length} on your roster</T>
        <Btn small primary label="+ Add writer" onPress={() => router.push('/new-writer')} />
      </View>
      {roster.length === 0 && <T mute>No one on the roster yet. Add your first writer, then invite them to sign in.</T>}
      {desktop ? (
        <Grid cols={cols}>
          {roster.map((w) => (
            <WriterCard key={w.id} w={w} />
          ))}
        </Grid>
      ) : (
        roster.map((w) => <WriterCard key={w.id} w={w} />)
      )}
      {archived.length > 0 && <Archived list={archived} />}
    </Screen>
  );
}
