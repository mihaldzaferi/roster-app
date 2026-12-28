import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { MonthBoard, MonthView } from '../../components/MonthView';
import { SessionList } from '../../components/Rows';
import { Avatar, Card, Columns, Empty, HeaderButton, Screen, Section, Seg, Segmented, T } from '../../components/ui';
import { MANAGER_ID, ROSTER, Session, Task, bySessionTime } from '../../lib/data';
import { addDays, groupInOrder, monthLabel, weekRange } from '../../lib/dates';
import { useLayout } from '../../lib/layout';
import { useStore } from '../../lib/store';
import { useColors } from '../../lib/theme';

type Key = 'upcoming' | 'past' | 'follow' | 'all';
const FILTERS: Record<Key, [string, (s: Session, today: string) => boolean]> = {
  upcoming: ['Upcoming', (s, t) => s.date >= t],
  past: ['Past', (s, t) => s.date < t],
  follow: ['Needs follow-up', (s) => ['Needs follow-up', 'Needs booking', 'Hold'].includes(s.status)],
  all: ['All', () => true],
};

const isKey = (k?: string): k is Key => !!k && k in FILTERS;

function ListView({ sessions }: { sessions: Session[] }) {
  const { today } = useStore();
  const { desktop } = useLayout();
  // Home's "Need attention" opens this list on Needs follow-up.
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  const [key, setKey] = useState<Key>(isKey(filter) ? filter : 'upcoming');
  const [seen, setSeen] = useState(filter);
  if (filter !== seen) {
    setSeen(filter);
    if (isKey(filter)) setKey(filter);
  }
  const [, sunday] = weekRange(today);
  let list = sessions.filter((s) => FILTERS[key][1](s, today)).sort(bySessionTime);
  if (key === 'past') list = list.reverse();
  // Upcoming sessions get "This week" / "Next week" first; everything else groups by month.
  const groups = groupInOrder(list, (s) => {
    if (key === 'upcoming' && s.date <= sunday) return 'This week';
    if (key === 'upcoming' && s.date <= addDays(sunday, 7)) return 'Next week';
    return monthLabel(s.date, today);
  });

  return (
    <>
      <Seg
        bleed={!desktop}
        value={key}
        onChange={setKey}
        options={(Object.keys(FILTERS) as Key[]).map((k) => ({
          key: k,
          label: FILTERS[k][0],
          count: sessions.filter((s) => FILTERS[k][1](s, today)).length,
        }))}
      />
      {groups.length ? (
        groups.map((g) => (
          <Section key={g.label} small title={g.label} count={g.items.length}>
            <Card style={{ paddingVertical: 4 }}>
              <SessionList list={g.items} />
            </Card>
          </Section>
        ))
      ) : (
        <Card>
          <Empty text="No sessions here." />
        </Card>
      )}
    </>
  );
}

function PeopleIcon({ on }: { on: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? 'rgba(255,255,255,0.2)' : c.sunk }}>
      <Ionicons name="people" size={14} color={on ? c.onAcc : c.mute} />
    </View>
  );
}

/** Whose schedule: everyone's, your own, or one writer's. */
type Who = 'all' | 'me' | string;

/**
 * Sessions as a grouped list or a month calendar (which also shows task deadlines). On desktop
 * the list has a small calendar beside it, and Month is a full-size calendar. Managers can
 * narrow it to their own schedule or one writer's.
 */
export default function Schedule() {
  const { isManager, sessions, tasks } = useStore();
  const { desktop, split } = useLayout();
  const [view, setView] = useState<'list' | 'month'>('list');
  const [who, setWho] = useState<Who>('all');
  // A writer taken off the roster while their schedule was showing: back to everyone.
  const shown: Who = who === 'all' || who === 'me' || ROSTER.some((w) => w.id === who) ? who : 'all';
  // You book and follow every session, so "Me" is all sessions with only your own tasks;
  // a writer's schedule is the sessions they're booked on and their tasks.
  const lists: { sessions: Session[]; tasks: Task[] } =
    shown === 'all'
      ? { sessions, tasks }
      : shown === 'me'
        ? { sessions, tasks: tasks.filter((t) => t.who === MANAGER_ID) }
        : { sessions: sessions.filter((s) => s.w.includes(shown)), tasks: tasks.filter((t) => t.who === shown) };
  return (
    <Screen
      title="Schedule"
      right={
        isManager ? (
          <HeaderButton primary icon="add" label={desktop ? 'New session' : undefined} accessibilityLabel="New session" onPress={() => router.push('/new-session')} />
        ) : undefined
      }
    >
      <View style={{ gap: 12 }}>
        <View style={desktop ? { width: 280 } : undefined}>
          <Segmented
            value={view}
            onChange={setView}
            options={[
              { key: 'list', label: 'List' },
              { key: 'month', label: 'Month' },
            ]}
          />
        </View>
        {isManager && ROSTER.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {desktop && <T mute size={13}>Showing</T>}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Seg<Who>
                bleed={!desktop}
                value={shown}
                onChange={setWho}
                options={[
                  { key: 'all', label: 'Everyone', lead: <PeopleIcon on={shown === 'all'} /> },
                  { key: 'me', label: 'Me', lead: <Avatar id={MANAGER_ID} size={24} /> },
                  ...ROSTER.map((w) => ({ key: w.id, label: w.name, lead: <Avatar id={w.id} size={24} /> })),
                ]}
              />
            </View>
          </View>
        )}
      </View>
      {view === 'month' ? (
        desktop ? <MonthBoard {...lists} /> : <MonthView {...lists} />
      ) : split ? (
        <Columns left={[<ListView key="l" sessions={lists.sessions} />]} right={[<MonthView key="m" {...lists} />]} />
      ) : (
        <ListView sessions={lists.sessions} />
      )}
    </Screen>
  );
}
