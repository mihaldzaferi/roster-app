import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SessionRow, TaskRow } from '../../components/Rows';
import {
  Avatar,
  AvatarStack,
  Btn,
  Card,
  Columns,
  Empty,
  HeaderButton,
  IconName,
  Kpi,
  KpiNumber,
  KpiRow,
  LinkText,
  ListRow,
  Pill,
  PressCard,
  Screen,
  Section,
  T,
} from '../../components/ui';
import { MANAGER_ID, ROSTER, Session, Task, authorName, bySessionTime, firstName, idForName, nameOf, sessionTime, sessionTone, writerById } from '../../lib/data';
import { addDays, dateLine, dayMsg, fmt, fmtShort, greet, weekRange } from '../../lib/dates';
import { useLayout } from '../../lib/layout';
import { useStore } from '../../lib/store';
import { Tone, toneColors, useColors } from '../../lib/theme';

/*
 * Home answers one question: what needs me now? Everything else lives in its own tab,
 * one tap away, so this screen stays short. Every number and list here opens the full view.
 */

/** `of` shows the number as "n / of": yours out of everyone's. */
type Stat = { n: number; of?: number; label: string; icon: IconName; tone: Tone; onPress?: () => void };

/** Key numbers side by side in one card; separate tiles on desktop. */
function Stats({ items }: { items: Stat[] }) {
  const c = useColors();
  const { desktop } = useLayout();
  if (desktop) {
    return (
      <KpiRow>
        {items.map((it) => (
          <Kpi key={it.label} n={it.n} of={it.of} label={it.label} icon={it.icon} tone={it.tone} onPress={it.onPress} />
        ))}
      </KpiRow>
    );
  }
  return (
    <Card style={{ flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 0 }}>
      {items.map((it, i) => (
        <Pressable
          key={it.label}
          onPress={it.onPress}
          disabled={!it.onPress}
          accessibilityRole={it.onPress ? 'button' : undefined}
          accessibilityLabel={it.of !== undefined ? `${it.n} of ${it.of} ${it.label}` : `${it.n} ${it.label}`}
          style={({ pressed }) => ({
            flex: 1,
            alignItems: 'center',
            gap: 2,
            paddingHorizontal: 6,
            borderLeftWidth: i ? StyleSheet.hairlineWidth : 0,
            borderLeftColor: c.line,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={it.icon} size={15} color={toneColors(c, it.tone).fg} />
            <KpiNumber n={it.n} of={it.of} size={24} />
          </View>
          <Text numberOfLines={2} style={{ fontSize: 12, color: c.mute, textAlign: 'center' }}>
            {it.label}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

/** The next session as one prominent card, with a link to the rest of the schedule. */
function UpNext({ upcoming }: { upcoming: Session[] }) {
  const c = useColors();
  const { today } = useStore();
  const next = upcoming[0];
  if (!next) {
    return (
      <Section small title="Up next">
        <Card>
          <Empty text="No sessions booked yet." />
        </Card>
      </Section>
    );
  }
  const [, sunday] = weekRange(today);
  const moreThisWeek = upcoming.filter((s) => s !== next && s.date <= sunday).length;
  const more = moreThisWeek ? `${moreThisWeek} more this week` : upcoming.length > 1 ? `${upcoming.length - 1} more coming up` : 'Open schedule';
  const isToday = next.date === today;
  return (
    <Section small title="Up next">
      <PressCard onPress={() => router.push(`/session/${next.id}`)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ width: 66, paddingVertical: 10, borderRadius: 16, backgroundColor: c.acc, alignItems: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: c.onAcc, opacity: 0.85 }}>
              {isToday ? 'Today' : fmt(next.date, { weekday: 'short' })}
            </Text>
            <Text style={{ fontSize: 28, fontWeight: '800', color: c.onAcc, fontVariant: ['tabular-nums'] }}>{fmt(next.date, { day: 'numeric' })}</Text>
            <Text style={{ fontSize: 12, color: c.onAcc, opacity: 0.85 }}>{fmt(next.date, { month: 'short' })}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T bold size={18} numberOfLines={1}>
              {next.artist || 'Writing session'}
            </T>
            <T mute size={14} numberOfLines={1}>
              {[sessionTime(next), next.studio === 'TBC' ? 'Studio TBC' : next.studio, next.city].filter(Boolean).join(' · ')}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <AvatarStack ids={next.w} size={22} />
              <T mute size={13} numberOfLines={1} style={{ flex: 1 }}>
                {next.w.map(firstName).concat(next.ext).join(', ')}
              </T>
            </View>
          </View>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: 14,
            paddingTop: 12,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: c.line,
          }}
        >
          <Pill label={next.status} tone={sessionTone(next.status)} />
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => router.navigate('/sessions')}
            hitSlop={8}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
          >
            <T bold size={14} style={{ color: c.acc }}>
              {more}
            </T>
            <Ionicons name="chevron-forward" size={15} color={c.acc} />
          </Pressable>
        </View>
      </PressCard>
    </Section>
  );
}

/** Only what's overdue or due by tomorrow; the full list is in Tasks. */
function DueSoon({ list }: { list: Task[] }) {
  const c = useColors();
  const { today } = useStore();
  const { desktop } = useLayout();
  const due = list.filter((t) => !t.done && t.due <= addDays(today, 1)).sort((a, b) => a.due.localeCompare(b.due));
  const shown = due.slice(0, desktop ? 6 : 3);
  const canAdd = true;
  return (
    <Section small title="Due soon" count={due.length} action={{ label: 'View all', onPress: () => router.navigate('/tasks') }}>
      <Card style={{ paddingVertical: 4 }}>
        {shown.length ? (
          shown.map((t, i) => <TaskRow key={t.id} task={t} showWho={false} compact last={!canAdd && i === shown.length - 1} />)
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14 }}>
            <Ionicons name="checkmark-circle" size={20} color={c.ok} />
            <T mute>Nothing due today or tomorrow.</T>
          </View>
        )}
        {canAdd && (
          <Pressable
            onPress={() => router.push('/new-task')}
            hitSlop={6}
            accessibilityRole="button"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingVertical: 12,
              alignSelf: 'flex-start',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Ionicons name="add-circle" size={22} color={c.acc} />
            <T bold size={15} style={{ color: c.acc }}>
              New task
            </T>
          </Pressable>
        )}
      </Card>
    </Section>
  );
}

type Attention = { key: string; icon: IconName; tone: Tone; title: string; sub: string; pill: string; go: () => void };

/** The few things waiting on the manager, worst first. Shows three until expanded. */
function NeedsAttention({ items }: { items: Attention[] }) {
  const c = useColors();
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, 3);
  return (
    <Section
      small
      title="Needs attention"
      count={items.length}
      action={items.length > 3 ? { label: all ? 'Show less' : 'Show all', onPress: () => setAll((v) => !v) } : undefined}
    >
      <Card style={{ paddingVertical: 4 }}>
        {shown.map((a, i) => (
          <ListRow key={a.key} last={i === shown.length - 1} onPress={a.go}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: toneColors(c, a.tone).bg, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name={a.icon} size={17} color={toneColors(c, a.tone).fg} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T bold numberOfLines={1}>
                  {a.title}
                </T>
                <T mute size={13} numberOfLines={1}>
                  {a.sub}
                </T>
              </View>
              <Pill label={a.pill} tone={a.tone} dot={false} />
            </View>
          </ListRow>
        ))}
      </Card>
    </Section>
  );
}

/** A new workspace has no one on the roster yet. */
function NoWriters() {
  return (
    <Card style={{ gap: 10 }}>
      <Empty text="No one on your roster yet. Add your first writer, then invite them to sign in." />
      <Btn small primary label="+ Add writer" onPress={() => router.push('/new-writer')} style={{ alignSelf: 'flex-start' }} />
    </Card>
  );
}

/** Everyone on the roster as one row of avatars; the badge counts their open tasks. */
function RosterStrip() {
  const c = useColors();
  const { data } = useStore();
  if (!ROSTER.length) {
    return (
      <Section small title="Your roster">
        <NoWriters />
      </Section>
    );
  }
  return (
    <Section small title="Your roster" action={{ label: 'All writers', onPress: () => router.push('/writers') }}>
      <Card style={{ flexDirection: 'row', paddingHorizontal: 6, paddingVertical: 14 }}>
        {ROSTER.map((w) => {
          const open = data.T.filter((t) => t.who === w.id && !t.done).length;
          return (
            <Pressable
              key={w.id}
              onPress={() => router.push(`/writer/${w.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${w.name}${open ? `, ${open} open tasks` : ''}`}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}
            >
              <View>
                <Avatar id={w.id} size={44} />
                {open > 0 && (
                  <View
                    style={{
                      position: 'absolute',
                      top: -3,
                      right: -5,
                      minWidth: 20,
                      height: 20,
                      borderRadius: 10,
                      paddingHorizontal: 5,
                      backgroundColor: c.acc,
                      borderWidth: 2,
                      borderColor: c.panel,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '700', color: c.onAcc }}>{open}</Text>
                  </View>
                )}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 12, color: c.ink }}>
                {firstName(w.id)}
              </Text>
            </Pressable>
          );
        })}
      </Card>
    </Section>
  );
}

/** Desktop: the roster as a list, with each writer's role and open tasks. */
function RosterList() {
  const { data } = useStore();
  if (!ROSTER.length) {
    return (
      <Section small title="Your roster">
        <NoWriters />
      </Section>
    );
  }
  return (
    <Section small title="Your roster" count={ROSTER.length} action={{ label: 'All writers', onPress: () => router.push('/writers') }}>
      <Card style={{ paddingVertical: 4 }}>
        {ROSTER.map((w, i) => {
          const open = data.T.filter((t) => t.who === w.id && !t.done && t.vis !== 'private').length;
          return (
            <ListRow key={w.id} last={i === ROSTER.length - 1} onPress={() => router.push(`/writer/${w.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Avatar id={w.id} size={34} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T bold numberOfLines={1}>
                    {w.name}
                  </T>
                  <T mute size={12} numberOfLines={1}>
                    {w.role} · {w.city}
                  </T>
                </View>
                {open > 0 && <Pill label={`${open} open`} tone="acc" dot={false} />}
              </View>
            </ListRow>
          );
        })}
      </Card>
    </Section>
  );
}

/** Desktop: the rest of this week's sessions, after Up next. */
function ThisWeek({ upcoming }: { upcoming: Session[] }) {
  const { today } = useStore();
  const [, sunday] = weekRange(today);
  const week = upcoming.slice(1).filter((s) => s.date <= sunday);
  return (
    <Section small title="Later this week" count={week.length} action={{ label: 'Schedule', onPress: () => router.navigate('/sessions') }}>
      <Card style={{ paddingVertical: week.length ? 4 : 16 }}>
        {week.length ? week.map((s, i) => <SessionRow key={s.id} s={s} last={i === week.length - 1} />) : <Empty text="Nothing else booked this week." />}
      </Card>
    </Section>
  );
}

function Greeting({ manager }: { manager: boolean }) {
  const { today } = useStore();
  return (
    <View style={{ marginTop: 2 }}>
      <T mute size={15}>
        {dateLine(today)}
      </T>
      <T faint size={13} style={{ marginTop: 2 }}>
        {dayMsg(today, manager)}
      </T>
    </View>
  );
}

export default function Home() {
  const { data, today, isManager, me, sessions, songs, tasks } = useStore();
  const { desktop, split } = useLayout();
  const [wk0, wk1] = weekRange(today);
  const upcoming = sessions.filter((s) => s.date >= today).sort(bySessionTime);
  // What has to be done today, overdue included; nothing further ahead.
  const todo = tasks.filter((t) => !t.done && t.due <= today && !writerById(t.who)?.archived);

  if (isManager) {
    const thisWeek = data.S.filter((s) => s.date >= wk0 && s.date <= wk1).length;
    const booking = data.S.filter((s) => s.status === 'Needs booking').sort((a, b) => a.date.localeCompare(b.date));
    const follow = data.S.filter((s) => s.status === 'Needs follow-up').sort((a, b) => a.date.localeCompare(b.date));
    const awaiting = data.G.filter((g) => g.awaitingFeedback);
    const attention: Attention[] = [
      ...booking.map((s) => ({
        key: s.id,
        icon: 'alert' as const,
        tone: 'bad' as const,
        title: `${s.artist || 'Writing session'} · ${s.city}`,
        sub: `${fmt(s.date)} · not booked yet`,
        pill: 'Book',
        go: () => router.push(`/session/${s.id}`),
      })),
      ...follow.map((s) => ({
        key: s.id,
        icon: 'refresh' as const,
        tone: 'warn' as const,
        title: `${s.city} session · ${s.w.map(firstName).join(' & ')}`,
        sub: s.notes || `${fmt(s.date)} · needs a follow-up`,
        pill: 'Follow up',
        go: () => router.push(`/session/${s.id}`),
      })),
      ...awaiting.map((g) => ({
        key: g.id,
        icon: 'time' as const,
        tone: 'hold' as const,
        title: g.title,
        sub: `Waiting on ${g.artist}`,
        pill: 'Feedback',
        go: () => router.push(`/song/${g.id}`),
      })),
    ];
    const inProgress = data.G.filter((g) => ['Idea', 'Demo', 'Hold', 'Pitched'].includes(g.status)).length;
    const stats: Stat[] = [
      { n: thisWeek, label: 'Sessions this week', icon: 'mic', tone: 'acc', onPress: () => router.navigate('/sessions') },
      {
        n: todo.filter((t) => t.who === MANAGER_ID).length,
        of: todo.length,
        label: 'Tasks today (you / team)',
        icon: 'checkbox',
        tone: 'warn',
        onPress: () => router.navigate('/tasks'),
      },
      {
        n: attention.length,
        label: 'Need attention',
        icon: 'alert-circle',
        tone: 'bad',
        onPress: () => router.navigate({ pathname: '/sessions', params: { filter: 'follow' } }),
      },
      ...(desktop
        ? [{ n: inProgress, label: 'Songs in progress', icon: 'musical-notes', tone: 'hold', onPress: () => router.navigate('/songs') } as Stat]
        : []),
    ];
    const due = <DueSoon list={data.T.filter((t) => t.type === 'internal')} />;
    return (
      <Screen
        title={greet()}
        subtitle={<Greeting manager />}
        right={desktop ? <HeaderButton icon="add" label="New session" onPress={() => router.push('/new-session')} /> : undefined}
      >
        <Stats items={stats} />
        {split ? (
          <Columns
            left={[due, <NeedsAttention key="a" items={attention} />]}
            right={[<UpNext key="u" upcoming={upcoming} />, <ThisWeek key="w" upcoming={upcoming} />, <RosterList key="r" />]}
          />
        ) : (
          <>
            {due}
            <UpNext upcoming={upcoming} />
            <NeedsAttention items={attention} />
            <RosterStrip />
          </>
        )}
      </Screen>
    );
  }

  const inProgress = songs.filter((g) => ['Idea', 'Demo', 'Hold', 'Pitched'].includes(g.status));
  const feedback = songs
    .flatMap((g) => g.comments.map((cm) => ({ ...cm, g })))
    .filter((cm) => cm.by !== nameOf(me))
    .sort((a, b) => b.d.localeCompare(a.d))
    .slice(0, 2);
  const latest = feedback.length > 0 && (
    <Section small title="Latest feedback">
      <Card style={{ paddingVertical: 4 }}>
        {feedback.map((f, i) => (
          <ListRow key={i} last={i === feedback.length - 1} onPress={() => router.push(`/song/${f.g.id}`)}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Avatar id={idForName(f.by)} size={32} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <T bold numberOfLines={1} style={{ flex: 1 }}>
                    {f.g.title}
                  </T>
                  <T faint size={12}>
                    {fmtShort(f.d)}
                  </T>
                </View>
                <LinkText numberOfLines={2} text={f.t} />
                <T mute size={12}>
                  {authorName(f.by)}
                </T>
              </View>
            </View>
          </ListRow>
        ))}
      </Card>
    </Section>
  );
  return (
    <Screen title={`${greet()}, ${firstName(me)}`} subtitle={<Greeting manager={false} />}>
      <Stats
        items={[
          { n: upcoming.length, label: 'Upcoming sessions', icon: 'mic', tone: 'acc', onPress: () => router.navigate('/sessions') },
          { n: todo.length, label: 'Tasks today', icon: 'checkbox', tone: 'warn', onPress: () => router.navigate('/tasks') },
          { n: inProgress.length, label: 'Songs in progress', icon: 'musical-notes', tone: 'hold', onPress: () => router.navigate('/songs') },
        ]}
      />
      {split ? (
        <Columns left={[<DueSoon key="d" list={tasks} />, latest]} right={[<UpNext key="u" upcoming={upcoming} />, <ThisWeek key="w" upcoming={upcoming} />]} />
      ) : (
        <>
          <DueSoon list={tasks} />
          <UpNext upcoming={upcoming} />
          {latest}
        </>
      )}
    </Screen>
  );
}
