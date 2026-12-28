import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { TaskRow } from '../../components/Rows';
import { Btn, Card, CardTitle, Chip, Columns, Empty, Field, LinkText, ListRow, Pill, Screen, Seg, T } from '../../components/ui';
import { SESSION_STATUSES, SessionStatus, canSeeTask, contactNamed, creatorName, emailOf, nameOf, sessionTime, sessionTone, songTone } from '../../lib/data';
import { fmt } from '../../lib/dates';
import { useLayout } from '../../lib/layout';
import { openLink } from '../../lib/links';
import { useStore } from '../../lib/store';
import { useColors } from '../../lib/theme';

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { data, today, isManager, me, accountId, mutate, getSession } = useStore();
  const { desktop, split: wide } = useLayout();
  const s = getSession(id);
  if (!s || (!isManager && !s.w.includes(me))) {
    return (
      <Screen>
        <Empty text="This session no longer exists, or you don't have access to it." />
      </Screen>
    );
  }
  const tasks = data.T.filter((t) => t.l.s === s.id && canSeeTask(t, isManager, me));
  const songs = s.songs.map((gid) => data.G.find((g) => g.id === gid)).filter((g): g is NonNullable<typeof g> => !!g);
  const upcoming = s.date >= today;
  const creator = s.by;
  const creatorEmail = creator && creator !== accountId ? emailOf(creator) : '';
  /** Someone not on the roster: a link to their contact page when they're saved (managers only). */
  const outsider = (name: string) => {
    const x = isManager ? contactNamed(data, name) : undefined;
    return <Chip key={name} label={name} onPress={x ? () => router.push(`/contact/${x.id}`) : undefined} />;
  };
  // Somewhere a map can find: the studio's name and address, when the studio is known.
  const where = s.studio === 'TBC' ? '' : [s.studio, s.address, s.city].filter(Boolean).join(', ');

  const setStatus = (st: SessionStatus) => {
    if (st === s.status) return;
    mutate('change session status', (d) => {
      const x = d.S.find((y) => y.id === s.id);
      if (x) x.status = st;
    }, `Status set to ${st}`);
  };

  const header = (
    <View>
      <T bold size={desktop ? 30 : 22}>{fmt(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}</T>
      <T mute style={{ marginTop: 2 }}>{[sessionTime(s), s.studio, `${s.city}, ${s.country}`].filter(Boolean).join(' · ')}</T>
      <View style={{ marginTop: 8 }}>
        <Pill label={s.status} tone={sessionTone(s.status)} />
      </View>
    </View>
  );
  const status = isManager && (
    <Card>
      <CardTitle title="Status" />
      <Seg<SessionStatus> value={s.status} onChange={setStatus} options={SESSION_STATUSES.map((k) => ({ key: k, label: k }))} />
      <T mute size={12} style={{ marginTop: 8 }}>Use Hold when the date is held but not confirmed yet.</T>
    </Card>
  );
  const details = (
    <Card>
      <CardTitle
        title="Details"
        right={isManager ? <Btn small label="Edit" onPress={() => router.push({ pathname: '/new-session', params: { id: s.id } })} /> : undefined}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Field k="Time" v={sessionTime(s) || (isManager ? 'Not set yet' : '—')} />
        <Field k="Writers / producers" v={s.w.map(nameOf).join(', ')} />
        <Field
          k="Other writers & producers"
          v={s.ext.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>{s.ext.map(outsider)}</View> : '—'}
        />
        <Field k="Artist" v={s.artist ? <View style={{ flexDirection: 'row', marginTop: 3 }}>{outsider(s.artist)}</View> : 'Writing session'} />
        <Field
          k="Studio"
          v={
            <View>
              <T bold>{s.studio}</T>
              {!!s.address && <T mute size={13}>{s.address}</T>}
              {!!where && (
                <Pressable
                  onPress={() => openLink(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([where, s.country].join(', '))}`)}
                  accessibilityRole="link"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}
                >
                  <Ionicons name="navigate-outline" size={13} color={c.acc} />
                  <T size={13} style={{ color: c.acc, fontWeight: '600' }}>Open in Maps</T>
                </Pressable>
              )}
            </View>
          }
        />
        <Field k="City / country" v={`${s.city}, ${s.country}`} />
        <Field
          k="Created by"
          v={
            <View>
              <T bold>{creatorName(creator, accountId)}</T>
              {!!creatorEmail && (
                <Pressable onPress={() => openLink(`mailto:${creatorEmail}`)} accessibilityRole="link" accessibilityLabel={`Email ${creatorEmail}`}>
                  <T size={13} numberOfLines={1} style={{ color: c.acc }}>{creatorEmail}</T>
                </Pressable>
              )}
            </View>
          }
        />
      </View>

      <Btn small label="Calendar sync" style={{ alignSelf: 'flex-start', marginTop: 6 }} onPress={() => router.push('/calendar-sync')} />
    </Card>
  );
  const notes = (
    <Card>
      <CardTitle title="Notes" />
      {s.notes ? <LinkText text={s.notes} /> : <T mute>No notes yet.</T>}
    </Card>
  );
  const songList = (
    <Card>
      <CardTitle title="Songs from this session" />
      {songs.length ? (
        songs.map((g, i) => (
          <ListRow key={g.id} last={i === songs.length - 1} onPress={() => router.push(`/song/${g.id}`)}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T bold>{g.title}</T>
              <Pill label={g.status} tone={songTone(g.status)} />
            </View>
          </ListRow>
        ))
      ) : (
        <Empty text={upcoming ? 'The session hasn’t happened yet.' : 'No songs logged.'} />
      )}
    </Card>
  );
  const followUps = (
    <Card>
      <CardTitle
        title="Follow-up tasks"
        right={isManager ? <Btn small label="+ Task" onPress={() => router.push({ pathname: '/new-task', params: { s: s.id } })} /> : undefined}
      />
      {tasks.length ? tasks.map((t, i) => <TaskRow key={t.id} task={t} last={i === tasks.length - 1} />) : <Empty text="No follow-ups." />}
    </Card>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Session' }} />
      <Screen>
        {header}
        {wide && <Columns left={[details, notes, songList]} right={[status, followUps]} />}
        {!wide && status}
        {!wide && details}
        {!wide && notes}
        {!wide && songList}
        {!wide && followUps}
      </Screen>
    </>
  );
}
