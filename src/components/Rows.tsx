import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Session, Task, canEditTask, firstName, nameOf, sessionTime, sessionTone, writerById } from '../lib/data';
import { dueLabel, fmt, fmtShort } from '../lib/dates';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';
import { useCelebrate } from './Celebration';
import { HoverBg, hoverOf, transition } from './motion';
import { Chip, Empty, LinkText, Pill, T } from './ui';

export function TaskLinks({ task }: { task: Task }) {
  const { isManager, me, getSession, getSong } = useStore();
  const l = task.l;
  const chips: React.ReactNode[] = [];
  if (l.w && !(!isManager && l.w === me)) {
    chips.push(
      <Chip key="w" label={firstName(l.w)} onPress={isManager && writerById(l.w) ? () => router.push(`/writer/${l.w}`) : undefined} />,
    );
  }
  if (l.a) chips.push(<Chip key="a" label={l.a} />);
  const s = getSession(l.s);
  if (s) chips.push(<Chip key="s" label={`${s.city}, ${fmtShort(s.date)}`} onPress={() => router.push(`/session/${s.id}`)} />);
  const g = getSong(l.g);
  if (g) chips.push(<Chip key="g" label={g.title} onPress={() => router.push(`/song/${g.id}`)} />);
  if (!chips.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{chips}</View>;
}

/** `compact` drops the assignee and link chips, leaving one line: checkbox, title, due date. */
export function TaskRow({ task, showWho = true, last, compact }: { task: Task; showWho?: boolean; last?: boolean; compact?: boolean }) {
  const c = useColors();
  const { today, isManager, me, accountId, mutate } = useStore();
  const celebrate = useCelebrate();
  // Who made it, when that wasn't you (or the person it's for): so you know whom to ask.
  const creator = task.by ?? task.owner;
  const from = creator && creator !== accountId && creator !== task.who ? nameOf(creator) : '';
  const editable = canEditTask(task, isManager, me);
  const edit = () => router.push({ pathname: '/new-task', params: { id: task.id } });
  const box = useRef<View>(null);
  const fade = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const [checking, setChecking] = useState(false);
  const done = task.done || checking;
  const due = dueLabel(task.due, task.done, today);
  const native = Platform.OS !== 'web';

  const toggle = () => {
    if (task.done) {
      mutate('reopen task', (d) => {
        const t = d.T.find((x) => x.id === task.id);
        if (t) t.done = false;
      }, 'Task reopened');
      return;
    }
    if (checking) return;
    setChecking(true);
    box.current?.measureInWindow((x, y, w, h) => celebrate(x + w / 2, y + h / 2));
    Animated.sequence([
      Animated.spring(pop, { toValue: 1.35, useNativeDriver: native, speed: 40 }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: native, speed: 30 }),
    ]).start();
    Animated.timing(fade, { toValue: 0.35, duration: 420, delay: 80, useNativeDriver: native }).start(() => {
      mutate('complete task', (d) => {
        const t = d.T.find((x) => x.id === task.id);
        if (t) t.done = true;
      }, 'Task completed');
      setChecking(false);
      fade.setValue(1);
    });
  };

  return (
    <Animated.View
      style={{
        flexDirection: 'row',
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: c.line,
        opacity: fade,
      }}
    >
      <Pressable onPress={toggle} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={task.title}>
        {(state) => (
          <Animated.View
            ref={box}
            collapsable={false}
            style={[
              {
                width: 22,
                height: 22,
                borderRadius: 7,
                borderWidth: 1.8,
                borderColor: done ? c.ok : c.faint,
                backgroundColor: done ? c.ok : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 1,
                transform: [{ scale: pop }],
              },
              transition('background-color, border-color'),
              !done && hoverOf(state) && { borderColor: c.ok, backgroundColor: c.okSoft },
            ]}
          >
            {(done || hoverOf(state)) && <Ionicons name="checkmark" size={15} color={done ? '#fff' : c.ok} />}
          </Animated.View>
        )}
      </Pressable>
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
          {/* Tap the title to change the task. */}
          <Pressable
            onPress={editable ? edit : undefined}
            disabled={!editable}
            accessibilityRole={editable ? 'button' : undefined}
            accessibilityLabel={editable ? `Edit ${task.title}` : undefined}
            style={{ flex: 1 }}
          >
            {(state) => (
              <Text
                style={[
                  {
                    fontSize: 15,
                    fontWeight: '500',
                    color: done ? c.faint : hoverOf(state) ? c.acc : c.ink,
                    textDecorationLine: done ? 'line-through' : 'none',
                  },
                  transition('color'),
                ]}
              >
                {task.title}
              </Text>
            )}
          </Pressable>
          {task.vis === 'private' && compact && <Ionicons name="lock-closed" size={12} color={c.faint} accessibilityLabel="Private" style={{ marginTop: 3 }} />}
          <Text
            style={{
              fontSize: 12,
              fontWeight: due.tone === 'normal' ? '400' : '700',
              color: due.tone === 'late' ? c.bad : due.tone === 'soon' ? c.warn : c.mute,
            }}
          >
            {due.text}
          </Text>
        </View>
        {!!task.details && <LinkText mute size={13} numberOfLines={compact ? 1 : 4} text={task.details} style={done && { color: c.faint }} />}
        {!compact && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {showWho && isManager && <T mute size={12}>{task.who === 'mgr' ? 'Me' : firstName(task.who)} ·</T>}
            {!!from && <T mute size={12}>From {from} ·</T>}
            {task.vis === 'private' && <Chip label="Private" />}
            <TaskLinks task={task} />
          </View>
        )}
      </View>
    </Animated.View>
  );
}

function DateTile({ date, today }: { date: string; today: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 50, paddingVertical: 6, borderRadius: 12, alignItems: 'center', backgroundColor: today ? c.acc : c.sunk }}>
      <Text style={{ fontSize: 11, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase', color: today ? c.onAcc : c.mute }}>
        {today ? 'Today' : fmt(date, { weekday: 'short' })}
      </Text>
      <Text style={{ fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'], color: today ? c.onAcc : c.ink, marginTop: -1 }}>
        {fmt(date, { day: 'numeric' })}
      </Text>
      <Text style={{ fontSize: 11, color: today ? c.onAcc : c.mute, marginTop: -1 }}>{fmt(date, { month: 'short' })}</Text>
    </View>
  );
}

export function SessionRow({ s, last }: { s: Session; last?: boolean }) {
  const c = useColors();
  const { today } = useStore();
  const people = s.w.map(firstName).concat(s.ext).join(', ');
  return (
    <Pressable
      onPress={() => router.push(`/session/${s.id}`)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: c.line,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {(state) => (
        <>
          <HoverBg on={hoverOf(state)} />
          <DateTile date={s.date} today={s.date === today} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T bold size={16} numberOfLines={1} style={{ flex: 1 }}>{s.artist || 'Writing session'}</T>
              <Pill label={s.status} tone={sessionTone(s.status)} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="location-outline" size={13} color={c.mute} />
              <T mute size={13} numberOfLines={1} style={{ flex: 1 }}>
                {[sessionTime(s), s.studio === 'TBC' ? 'Studio TBC' : s.studio, s.city].filter(Boolean).join(' · ')}
              </T>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="people-outline" size={13} color={c.mute} />
              <T mute size={13} numberOfLines={1} style={{ flex: 1 }}>{people}</T>
            </View>
          </View>
        </>
      )}
    </Pressable>
  );
}

export function SessionList({ list, empty = 'No sessions.' }: { list: Session[]; empty?: string }) {
  if (!list.length) return <Empty text={empty} />;
  return (
    <View>
      {list.map((s, i) => (
        <SessionRow key={s.id} s={s} last={i === list.length - 1} />
      ))}
    </View>
  );
}
