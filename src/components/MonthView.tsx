import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCalendarSync } from '../lib/calendarSync';
import { Session, Task, bySessionTime, sessionTone } from '../lib/data';
import { fmt, isoOf } from '../lib/dates';
import { useLayout } from '../lib/layout';
import { useStore } from '../lib/store';
import { toneColors, useColors } from '../lib/theme';
import { Reveal, hoverOf, transition } from './motion';
import { SessionRow, TaskRow } from './Rows';
import { Card, Empty, IconName, Section, T } from './ui';

function NavButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [
        { width: 32, height: 32, borderRadius: 16, backgroundColor: c.sunk, alignItems: 'center', justifyContent: 'center', opacity: state.pressed ? 0.6 : 1 },
        transition(),
        hoverOf(state) && { backgroundColor: c.line },
      ]}
    >
      <Ionicons name={icon} size={18} color={c.acc} />
    </Pressable>
  );
}

/** The month on screen and the selected day, shared by the phone card and the desktop board. */
function useMonth() {
  const { today } = useStore();
  const t = new Date(today + 'T12:00:00');
  const [ym, setYm] = useState<[number, number]>([t.getFullYear(), t.getMonth()]);
  const [sel, setSel] = useState(today);
  const [y, m] = ym;
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const weeks = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => new Date(y, m, 1 - offset + w * 7 + i)),
  );

  const move = (d: number) => {
    const next = new Date(y, m + d, 1);
    setYm([next.getFullYear(), next.getMonth()]);
    // Keep the day card in step with the month on screen: today if it's in view, otherwise the 1st.
    setSel(next.getFullYear() === t.getFullYear() && next.getMonth() === t.getMonth() ? today : isoOf(next));
  };
  const goToday = () => {
    setYm([t.getFullYear(), t.getMonth()]);
    setSel(today);
  };
  const showingToday = y === t.getFullYear() && m === t.getMonth();
  return { y, m, first, weeks, sel, setSel, move, goToday, showingToday };
}

type Month = ReturnType<typeof useMonth>;

function MonthHeader({ month, size }: { month: Month; size: number }) {
  const c = useColors();
  return (
    <>
      <T bold size={size} style={{ flex: 1 }}>{month.first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</T>
      {!month.showingToday && (
        <Pressable onPress={month.goToday} hitSlop={8} accessibilityRole="button" style={{ paddingHorizontal: 6 }}>
          <T bold size={14} style={{ color: c.acc }}>Today</T>
        </Pressable>
      )}
      <NavButton icon="chevron-back" label="Previous month" onPress={() => month.move(-1)} />
      <NavButton icon="chevron-forward" label="Next month" onPress={() => month.move(1)} />
    </>
  );
}

function Legend() {
  const c = useColors();
  const synced = useCalendarSync().status === 'on';
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.acc }} />
        <T mute size={12}>Session</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 6, height: 6, transform: [{ rotate: '45deg' }], backgroundColor: c.warn }} />
        <T mute size={12}>Task deadline</T>
      </View>
      <View style={{ flex: 1 }} />
      <Pressable onPress={() => router.push('/calendar-sync')} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name={synced ? 'checkmark-circle' : 'sync'} size={14} color={synced ? c.ok : c.acc} />
        <T bold size={12} style={{ color: synced ? c.ok : c.acc }}>{synced ? 'Synced' : 'Sync'}</T>
      </Pressable>
    </>
  );
}

/** What the calendar shows: the sessions and tasks picked by Schedule's filter. */
type Lists = { sessions: Session[]; tasks: Task[] };

/** The selected day's sessions and open task deadlines. */
function DayDetails({ sel, sessions, tasks }: { sel: string } & Lists) {
  const { today } = useStore();
  const daySessions = sessions.filter((s) => s.date === sel).sort(bySessionTime);
  const dayTasks = tasks.filter((x) => !x.done && x.due === sel);
  return (
    <Section small title={sel === today ? `Today · ${fmt(sel, { day: 'numeric', month: 'long' })}` : fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })}>
      <Card style={{ paddingVertical: daySessions.length || dayTasks.length ? 4 : 16 }}>
        {daySessions.length === 0 && dayTasks.length === 0 && <Empty text="Nothing planned this day." />}
        {daySessions.map((s, i) => (
          <SessionRow key={s.id} s={s} last={i === daySessions.length - 1 && dayTasks.length === 0} />
        ))}
        {dayTasks.map((x, i) => (
          <TaskRow key={x.id} task={x} last={i === dayTasks.length - 1} />
        ))}
      </Card>
    </Section>
  );
}

/** Month grid with session and deadline markers, and the selected day's items below it. */
export function MonthView({ sessions, tasks }: Lists) {
  const c = useColors();
  const { today } = useStore();
  const month = useMonth();
  const { m, weeks, sel, setSel } = month;
  const sessionDays = new Set(sessions.map((s) => s.date));
  const taskDays = new Set(tasks.filter((x) => !x.done).map((x) => x.due));

  return (
    <>
      <Card style={{ padding: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, paddingLeft: 6 }}>
          <MonthHeader month={month} size={18} />
        </View>
        <View style={{ flexDirection: 'row' }}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', color: c.faint, fontSize: 12, fontWeight: '600', paddingBottom: 6 }}>{d}</Text>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={isoOf(week[0])} style={{ flexDirection: 'row' }}>
            {week.map((d) => {
              const k = isoOf(d);
              const inMonth = d.getMonth() === m;
              const isSel = k === sel;
              const isToday = k === today;
              return (
                <Pressable
                  key={k}
                  onPress={() => setSel(k)}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: 5 }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSel }}
                  accessibilityLabel={fmt(k)}
                >
                  {(state) => (
                    <>
                      <View
                        style={[
                          {
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: isSel ? c.acc : isToday ? c.accSoft : hoverOf(state) ? c.sunk : 'transparent',
                          },
                          transition('background-color', 120),
                        ]}
                      >
                        <Text style={{ color: isSel ? c.onAcc : inMonth ? c.ink : c.faint, fontWeight: isToday || isSel ? '700' : '400', fontVariant: ['tabular-nums'] }}>
                          {d.getDate()}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 3, height: 6, marginTop: 2 }}>
                        {sessionDays.has(k) && <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.acc }} />}
                        {taskDays.has(k) && <View style={{ width: 5, height: 5, transform: [{ rotate: '45deg' }], backgroundColor: c.warn }} />}
                      </View>
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 16, paddingTop: 10, marginTop: 6, paddingHorizontal: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          <Legend />
        </View>
      </Card>
      <DayDetails sel={sel} sessions={sessions} tasks={tasks} />
    </>
  );
}

function SessionChip({ s }: { s: Session }) {
  const c = useColors();
  const { fg, bg } = toneColors(c, sessionTone(s.status));
  return (
    <Pressable
      onPress={() => router.push(`/session/${s.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${s.artist || 'Writing session'}, ${s.status}`}
      style={(state) => [
        { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: bg, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
        transition(),
        hoverOf(state) && { transform: [{ translateY: -1 }], opacity: 0.85 },
      ]}
    >
      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: fg }} />
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 11.5, fontWeight: '600', color: fg }}>
        {s.start ? `${s.start} ` : ''}
        {s.artist || 'Writing session'}
      </Text>
    </Pressable>
  );
}

/** Desktop: a full-size month with each day's sessions written in, and the chosen day beside it. */
export function MonthBoard({ sessions, tasks }: Lists) {
  const c = useColors();
  const { today } = useStore();
  const { split } = useLayout();
  const month = useMonth();
  const { y, m, weeks, sel, setSel } = month;
  const byDay: Record<string, Session[]> = {};
  sessions.slice().sort(bySessionTime).forEach((s) => (byDay[s.date] ??= []).push(s));
  const deadlines: Record<string, number> = {};
  tasks.filter((x) => !x.done).forEach((x) => (deadlines[x.due] = (deadlines[x.due] ?? 0) + 1));

  return (
    <View style={{ flexDirection: split ? 'row' : 'column', alignItems: split ? 'flex-start' : 'stretch', gap: 24 }}>
      <Card style={{ flex: split ? 1 : undefined, minWidth: 0, padding: 0, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14 }}>
          <MonthHeader month={month} size={22} />
        </View>
        <View style={{ flexDirection: 'row', paddingHorizontal: 20, gap: 16, paddingBottom: 12 }}>
          <Legend />
        </View>
        <View style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <Text key={d} style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 8, color: c.faint, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 }}>
              {d}
            </Text>
          ))}
        </View>
        {/* Keyed by month so the grid fades in again when you change month. */}
        <Reveal key={`${y}-${m}`}>
          {weeks.map((week) => (
            <View key={isoOf(week[0])} style={{ flexDirection: 'row' }}>
              {week.map((d, i) => {
                const k = isoOf(d);
                const inMonth = d.getMonth() === m;
                const isSel = k === sel;
                const isToday = k === today;
                const list = byDay[k] ?? [];
                const due = deadlines[k] ?? 0;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setSel(k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSel }}
                    accessibilityLabel={fmt(k)}
                    style={(state) => [
                      { flex: 1, minWidth: 0, minHeight: 112, padding: 6, gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.line },
                      { backgroundColor: isSel ? c.accSoft : hoverOf(state) ? c.sunk : inMonth ? 'transparent' : c.bg },
                      transition('background-color', 120),
                    ]}
                  >
                    <View
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 13,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isToday ? c.acc : 'transparent',
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: isToday || isSel ? '700' : '500', color: isToday ? c.onAcc : inMonth ? c.ink : c.faint, fontVariant: ['tabular-nums'] }}>
                        {d.getDate()}
                      </Text>
                    </View>
                    {list.slice(0, 2).map((s) => (
                      <SessionChip key={s.id} s={s} />
                    ))}
                    {list.length > 2 && <T faint size={11} style={{ paddingHorizontal: 4 }}>+{list.length - 2} more</T>}
                    {due > 0 && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 }}>
                        <View style={{ width: 5, height: 5, transform: [{ rotate: '45deg' }], backgroundColor: c.warn }} />
                        <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: c.warn }}>{due} {due === 1 ? 'deadline' : 'deadlines'}</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Reveal>
      </Card>
      <View style={{ width: split ? 340 : undefined, gap: 24 }}>
        <Reveal key={sel}>
          <DayDetails sel={sel} sessions={sessions} tasks={tasks} />
        </Reveal>
      </View>
    </View>
  );
}
