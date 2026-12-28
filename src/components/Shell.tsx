import Ionicons from '@expo/vector-icons/Ionicons';
import { Href, router, usePathname } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { nameOf, writerById } from '../lib/data';
import { PAGE_MAX, isModalPath, useLayout } from '../lib/layout';
import { useStore } from '../lib/store';
import { useColors } from '../lib/theme';
import { closeForm } from './Form';
import { fadeInStyle, hoverOf, popInStyle, transition, web } from './motion';
import { Avatar, IconName, Screen } from './ui';

/*
 * The desktop frame of the web version: a sidebar instead of the bottom tab bar, a back bar
 * on pages opened from a list, and forms shown as dialogs over the page.
 */

const SCRIM = 'rgba(14, 12, 10, 0.45)';

/** How each role reads under your name. */
export const ROLE_LABEL: Record<string, string> = { admin: 'Admin', manager: 'Manager', publisher: 'Publisher', writer: 'Writer' };

/** The sidebar entry a page belongs to. A writer's page lights up that writer. */
function sectionOf(path: string) {
  if (path === '/') return 'home';
  if (path.startsWith('/session')) return 'schedule';
  if (path.startsWith('/song')) return 'songs';
  if (path === '/tasks') return 'tasks';
  if (path.startsWith('/writer/')) return path.slice('/writer/'.length);
  if (path.startsWith('/contact')) return 'contacts';
  return path.slice(1);
}

type Entry = { key: string; label: string; icon?: IconName; iconOn?: IconName; avatar?: string; href: Href; badge?: number };

export function Logo() {
  const c = useColors();
  // Three level-meter bars that bounce a few times when the app opens.
  const bar = (h: number, delay: number) => (
    <View
      style={[
        { width: 4, height: h, borderRadius: 2, backgroundColor: '#fff' },
        web({
          transformOrigin: 'bottom',
          animationKeyframes: [{ '0%': { transform: [{ scaleY: 1 }] }, '50%': { transform: [{ scaleY: 0.45 }] }, '100%': { transform: [{ scaleY: 1 }] } }],
          animationDuration: '700ms',
          animationDelay: `${delay}ms`,
          animationIterationCount: 3,
          animationTimingFunction: 'ease-in-out',
        }),
      ]}
    />
  );
  return (
    <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.acc, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3, paddingBottom: 9 }}>
      {bar(10, 0)}
      {bar(16, 120)}
      {bar(12, 240)}
    </View>
  );
}

function NavRow({ entry, active, rail, rowRef, onLayout }: {
  entry: Entry;
  active: boolean;
  rail: boolean;
  rowRef: (el: View | null) => void;
  onLayout: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      ref={rowRef}
      onPress={() => router.navigate(entry.href)}
      onLayout={onLayout}
      accessibilityRole="button"
      accessibilityLabel={entry.badge ? `${entry.label}, ${entry.badge}` : entry.label}
      accessibilityState={{ selected: active }}
      style={(state) => [
        // Writers' names may wrap onto a second line rather than be cut short.
        entry.avatar ? { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 38, paddingVertical: 5, borderRadius: 10 } : { flexDirection: 'row', alignItems: 'center', gap: 12, height: 40, borderRadius: 10 },
        rail ? { justifyContent: 'center' } : { paddingHorizontal: 12 },
        transition('background-color'),
        !active && hoverOf(state) && { backgroundColor: c.sunk },
      ]}
    >
      {entry.avatar ? (
        <Avatar id={entry.avatar} size={rail ? 28 : 24} />
      ) : (
        <Ionicons name={active ? entry.iconOn! : entry.icon!} size={20} color={active ? c.acc : c.mute} />
      )}
      {!rail && (
        <Text numberOfLines={entry.avatar ? 2 : 1} style={[{ flex: 1, fontSize: 14, lineHeight: 18, fontWeight: active ? '600' : '500', color: active ? c.acc : c.ink }, transition('color')]}>
          {entry.label}
        </Text>
      )}
      {/* In the icon rail a badge would cover a writer's initials, so only icons get one. */}
      {!!entry.badge && !(rail && entry.avatar) && (
        <View
          style={[
            { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: active || rail ? c.acc : c.accSoft },
            rail && { position: 'absolute', top: 1, right: 10, minWidth: 18, height: 18, borderWidth: 2, borderColor: c.panel },
          ]}
        >
          <Text style={{ fontSize: rail ? 10 : 11, fontWeight: '700', color: active || rail ? c.onAcc : c.acc, fontVariant: ['tabular-nums'] }}>{entry.badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

function GroupLabel({ text, rail }: { text: string; rail: boolean }) {
  const c = useColors();
  if (rail) return <View style={{ height: 1, backgroundColor: c.line, marginVertical: 12, marginHorizontal: 14 }} />;
  return (
    <Text style={{ fontSize: 11, fontWeight: '700', color: c.faint, textTransform: 'uppercase', letterSpacing: 0.8, paddingHorizontal: 12, marginTop: 20, marginBottom: 6 }}>
      {text}
    </Text>
  );
}

/** "N" opens a new task from anywhere, unless you're typing. */
function useNewTaskShortcut(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== 'n') return;
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      e.preventDefault();
      router.push('/new-task');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
}

export function Sidebar() {
  const c = useColors();
  const { rail, sidebar } = useLayout();
  const { isManager, me, accountId, accountRole, tasks, data, managerName } = useStore();
  const path = usePathname();
  const modal = isModalPath(path);
  // While a dialog is open, keep showing the page underneath it as the current one.
  const [page, setPage] = useState(path);
  if (!modal && page !== path) setPage(path);
  const active = sectionOf(page);
  useNewTaskShortcut(!modal);

  // Your own open tasks, not the whole team's.
  const open = tasks.filter((t) => !t.done && t.who === accountId).length;
  const main: Entry[] = [
    { key: 'home', label: 'Home', icon: 'home-outline', iconOn: 'home', href: '/' },
    { key: 'schedule', label: 'Schedule', icon: 'calendar-outline', iconOn: 'calendar', href: '/sessions' },
    { key: 'songs', label: 'Songs', icon: 'musical-notes-outline', iconOn: 'musical-notes', href: '/songs' },
    { key: 'tasks', label: 'Tasks', icon: 'checkbox-outline', iconOn: 'checkbox', href: '/tasks', badge: open },
  ];
  const workspace: Entry[] = [
    isManager
      ? { key: 'writers', label: 'Writers', icon: 'people-outline', iconOn: 'people', href: '/writers' }
      : { key: me, label: 'My profile', icon: 'person-outline', iconOn: 'person', href: `/writer/${me}` },
    ...(isManager ? [{ key: 'contacts', label: 'Contacts', icon: 'albums-outline', iconOn: 'albums', href: '/contacts' } as Entry] : []),
    { key: 'stats', label: 'Stats', icon: 'stats-chart-outline', iconOn: 'stats-chart', href: '/stats' },
    ...(isManager ? [{ key: 'team', label: 'Team & access', icon: 'lock-closed-outline', iconOn: 'lock-closed', href: '/team' } as Entry] : []),
    { key: 'calendar-sync', label: 'Calendar sync', icon: 'sync-outline', iconOn: 'sync', href: '/calendar-sync' },
  ];
  const roster: Entry[] = isManager
    ? data.W.filter((w) => !w.archived).map((w) => ({ key: w.id, label: w.name, avatar: w.id, href: `/writer/${w.id}` as Href, badge: data.T.filter((t) => t.who === w.id && !t.done && t.vis !== 'private').length || undefined }))
    : [];

  // One highlight slides between entries instead of each entry lighting up on its own.
  const [rows, setRows] = useState<Record<string, { y: number; h: number }>>({});
  const [top] = useState(() => new Animated.Value(0));
  const [height] = useState(() => new Animated.Value(40));
  const [shown] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  const target = rows[active];
  useEffect(() => {
    if (!target) {
      Animated.timing(shown, { toValue: 0, duration: 120, useNativeDriver: false }).start();
      return;
    }
    if (!placed.current) {
      top.setValue(target.y);
      height.setValue(target.h);
      placed.current = true;
    }
    Animated.parallel([
      Animated.spring(top, { toValue: target.y, useNativeDriver: false, speed: 20, bounciness: 5 }),
      Animated.spring(height, { toValue: target.h, useNativeDriver: false, speed: 20, bounciness: 0 }),
      Animated.timing(shown, { toValue: 1, duration: 160, useNativeDriver: false }),
    ]).start();
  }, [target, top, height, shown]);
  // On the web a row only reports its layout when its own size changes. When a long name above
  // wraps onto a second line, the rows below move without resizing, so every row is measured
  // again whenever any row or the list itself changes size.
  const rowEls = useRef<Record<string, View | null>>({});
  const measureAll = useCallback(() => {
    const next: Record<string, { y: number; h: number }> = {};
    for (const [key, node] of Object.entries(rowEls.current)) {
      const el = node as unknown as HTMLElement | null;
      if (el && typeof el.offsetTop === 'number') next[key] = { y: el.offsetTop, h: el.offsetHeight };
    }
    setRows((r) => {
      const keys = Object.keys(next);
      const same = keys.length === Object.keys(r).length && keys.every((k) => r[k]?.y === next[k].y && r[k]?.h === next[k].h);
      return same ? r : next;
    });
  }, []);

  const row = (e: Entry) => (
    <NavRow
      key={e.key}
      entry={e}
      active={active === e.key}
      rail={rail}
      rowRef={(el) => {
        if (el) rowEls.current[e.key] = el;
        else delete rowEls.current[e.key];
      }}
      onLayout={measureAll}
    />
  );

  return (
    <View style={{ width: sidebar, backgroundColor: c.panel, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: c.line, paddingTop: 18 }}>
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 }, rail ? { justifyContent: 'center' } : { paddingHorizontal: 22 }]}>
        <Logo />
        {!rail && <Text style={{ fontSize: 21, fontWeight: '800', color: c.ink, letterSpacing: -0.6 }}>Roster</Text>}
      </View>

      <Pressable
        onPress={() => router.push('/new-task')}
        accessibilityRole="button"
        accessibilityLabel="New task"
        style={(state) => [
          { height: 40, borderRadius: 11, backgroundColor: c.acc, flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 14 },
          rail ? { justifyContent: 'center' } : { paddingHorizontal: 12 },
          transition(),
          hoverOf(state) && { opacity: 0.9, transform: [{ translateY: -1 }] },
          state.pressed && { transform: [{ scale: 0.98 }] },
        ]}
      >
        <Ionicons name="add" size={21} color={c.onAcc} />
        {!rail && <Text style={{ flex: 1, color: c.onAcc, fontSize: 14, fontWeight: '600' }}>New task</Text>}
      </Pressable>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 12 }} onLayout={measureAll}>
          <Animated.View
            pointerEvents="none"
            style={{ position: 'absolute', left: 12, right: 12, top, height, opacity: shown, borderRadius: 10, backgroundColor: c.accSoft }}
          />
          {main.map(row)}
          <GroupLabel text="Workspace" rail={rail} />
          {workspace.map(row)}
          {roster.length > 0 && <GroupLabel text="Roster" rail={rail} />}
          {roster.map(row)}
        </View>
      </ScrollView>

      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, padding: 10 }}>
        <Pressable
          onPress={() => router.navigate('/profile')}
          accessibilityRole="button"
          accessibilityLabel="Profile and settings"
          style={(state) => [
            { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 12 },
            rail && { justifyContent: 'center' },
            transition('background-color'),
            { backgroundColor: active === 'profile' ? c.accSoft : hoverOf(state) ? c.sunk : 'transparent' },
          ]}
        >
          <Avatar id={accountId} size={34} />
          {!rail && (
            <>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: c.ink }}>{isManager ? managerName || 'You' : nameOf(me)}</Text>
                <Text numberOfLines={1} style={{ fontSize: 12, color: c.mute }}>{isManager ? ROLE_LABEL[accountRole] : writerById(me)?.role}</Text>
              </View>
              <Ionicons name="settings-outline" size={18} color={c.faint} />
            </>
          )}
        </Pressable>
      </View>

      {/* Dims the sidebar along with the page while a dialog is open. */}
      {modal && (
        <Pressable
          accessibilityLabel="Close dialog"
          onPress={() => closeForm()}
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }, fadeInStyle()]}
        />
      )}
    </View>
  );
}

/** Where Back goes when a page was opened directly and has nothing behind it. */
const PARENT: Record<string, Href> = { 'song/[id]': '/songs', 'session/[id]': '/sessions', 'writer/[id]': '/writers', 'contact/[id]': '/contacts' };

/** The top bar of a page opened from a list: Back, then the page's name. Back never leaves the app. */
export function DesktopHeader({ options, navigation, route }: {
  options: { title?: string };
  navigation: { canGoBack: () => boolean; goBack: () => void };
  route: { name: string };
}) {
  const c = useColors();
  const { isManager } = useStore();
  const back = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else router.replace(route.name === 'writer/[id]' && !isManager ? '/' : PARENT[route.name] ?? '/');
  };
  return (
    <View style={{ backgroundColor: c.bg }}>
      <View style={{ width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', paddingHorizontal: 40, paddingTop: 24, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={(state) => [
            { flexDirection: 'row', alignItems: 'center', gap: 2, height: 34, paddingLeft: 8, paddingRight: 14, borderRadius: 17, backgroundColor: c.panel, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line },
            transition(),
            hoverOf(state) && { backgroundColor: c.sunk, borderColor: c.faint },
          ]}
        >
          {(state) => (
            <>
              <View style={[transition('transform'), hoverOf(state) && { transform: [{ translateX: -2 }] }]}>
                <Ionicons name="chevron-back" size={17} color={c.acc} />
              </View>
              <Text style={{ color: c.acc, fontWeight: '600', fontSize: 14 }}>Back</Text>
            </>
          )}
        </Pressable>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.mute }}>{options.title}</Text>
      </View>
    </View>
  );
}

/**
 * The frame for a form opened over the page (New task, New session, Sync calendar): a dialog
 * on desktop, closed with ×, Esc or a click outside; a plain screen in a phone's modal sheet.
 */
export function Sheet({ title, fallback = '/', children }: { title: string; fallback?: Href; children: React.ReactNode }) {
  const c = useColors();
  const { desktop } = useLayout();
  useEffect(() => {
    if (!desktop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeForm(fallback);
    };
    // Capture phase: text fields stop Escape from bubbling up, and the title field has focus.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [desktop, fallback]);

  if (!desktop) return <Screen>{children}</Screen>;
  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 32 }]}>
      <Pressable accessibilityLabel="Close dialog" onPress={() => closeForm(fallback)} style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }, fadeInStyle()]} />
      <View
        role="dialog"
        aria-label={title}
        style={[
          { width: '100%', maxWidth: 640, maxHeight: '100%', backgroundColor: c.bg, borderRadius: 22, overflow: 'hidden' },
          { shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 48, shadowOffset: { width: 0, height: 24 } },
          popInStyle(),
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }}>
          <Text style={{ flex: 1, fontSize: 22, fontWeight: '800', color: c.ink, letterSpacing: -0.5 }}>{title}</Text>
          <Pressable
            onPress={() => closeForm(fallback)}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={(state) => [
              { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sunk },
              transition(),
              hoverOf(state) && { backgroundColor: c.line, transform: [{ rotate: '90deg' }] },
            ]}
          >
            <Ionicons name="close" size={19} color={c.mute} />
          </Pressable>
        </View>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 24, gap: 20 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </View>
  );
}
