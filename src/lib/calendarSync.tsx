import { isRunningInExpoGo } from 'expo';
import * as Cal from 'expo-calendar';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { Session, Task, firstName, nameOf } from './data';
import { isoOf } from './dates';
import { useStore } from './store';

/*
 * Mirrors sessions and open task deadlines into a "Roster" calendar in the phone's own
 * Calendar app. The calendar itself is the saved state: if it exists and we have access,
 * sync is on. Each event's URL (roster://...) is its key, so a sync only touches what changed,
 * and tapping the link in Calendar opens the right screen in Roster.
 */

const TITLE = 'Roster';
const COLOR = '#4b3fd1';

/** 'expo-go': expo-calendar isn't bundled in Expo Go, so syncing needs a development build. */
export type SyncSupport = 'ok' | 'expo-go' | 'unsupported';
const support: SyncSupport =
  Platform.OS !== 'ios' && Platform.OS !== 'android' ? 'unsupported' : isRunningInExpoGo() ? 'expo-go' : 'ok';

export type SyncStatus = 'checking' | 'off' | 'on' | 'denied';

/** `start`/`end` (HH:MM) make it a timed event; without them it's all-day. */
type Item = { url: string; title: string; date: string; start?: string; end?: string; location: string | null; notes: string };

const sessionItem = (s: Session): Item => {
  const who = s.w.map(firstName).concat(s.ext).join(', ');
  return {
    url: `roster://session/${s.id}`,
    title: `${s.artist ? `${s.artist} session` : 'Writing session'}${s.status === 'Hold' ? ' (Hold)' : ''}`,
    date: s.date,
    start: s.start,
    end: s.end,
    location: [s.studio === 'TBC' ? '' : s.studio, s.city, s.country].filter(Boolean).join(', '),
    notes: [`Status: ${s.status}`, who && `With: ${who}`, s.notes].filter(Boolean).join('\n'),
  };
};

const taskItem = (t: Task): Item => ({
  url: `roster://tasks?task=${t.id}`,
  title: `Due: ${t.title}`,
  date: t.due,
  location: null,
  notes: [`For: ${nameOf(t.who)}`, `Priority: ${t.prio}`, t.details].filter(Boolean).join('\n'),
});

/** All-day range for an ISO date. iOS wants start and end on the same day; Android wants UTC midnights a day apart. */
function dayRange(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  if (Platform.OS === 'android') return { startDate: new Date(Date.UTC(y, m - 1, d)), endDate: new Date(Date.UTC(y, m - 1, d + 1)) };
  const day = new Date(y, m - 1, d);
  return { startDate: day, endDate: day };
}

/** A session with a start time; without an end it's shown as an hour long. */
function timeRange(iso: string, start: string, end?: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const at = (hm: string) => {
    const [h, min] = hm.split(':').map(Number);
    return new Date(y, m - 1, d, h, min);
  };
  const startDate = at(start);
  return { startDate, endDate: end ? at(end) : new Date(startDate.getTime() + 3600e3) };
}

const eventFields = (i: Item) => ({
  title: i.title,
  location: i.location,
  notes: i.notes,
  url: i.url,
  allDay: !i.start,
  ...(i.start ? timeRange(i.date, i.start, i.end) : dayRange(i.date)),
});

const unchanged = (e: Cal.ExpoCalendarEvent, i: Item) => {
  const want = eventFields(i);
  return (
    !!e.allDay === want.allDay &&
    (want.allDay || (new Date(e.startDate).getTime() === want.startDate.getTime() && new Date(e.endDate).getTime() === want.endDate.getTime())) &&
    e.title === i.title &&
  (e.location || null) === (i.location || null) &&
    (e.notes || '') === i.notes &&
    isoOf(new Date(e.startDate)) === i.date
  );
};

async function findCalendar() {
  const all = await Cal.getCalendars(Cal.EntityTypes.EVENT);
  return all.find((c) => c.title === TITLE && c.allowsModifications);
}

async function createCalendar() {
  const base = { title: TITLE, color: COLOR, entityType: Cal.EntityTypes.EVENT };
  if (Platform.OS === 'android') {
    return Cal.createCalendar({
      ...base,
      name: 'roster',
      ownerAccount: 'personal',
      accessLevel: Cal.CalendarAccessLevel.OWNER,
      source: { isLocalAccount: true, name: TITLE, type: 'LOCAL' },
    });
  }
  // iCloud first so it also shows on the user's iPad and Mac. When iCloud Calendars is on,
  // iOS hides "On My iPhone" calendars, so the local source is only a last resort.
  const sources = Cal.getSourcesSync();
  let fallback: Cal.Source | undefined;
  try {
    fallback = Cal.getDefaultCalendarSync().source;
  } catch {}
  const candidates = [
    sources.find((s) => s.type === Cal.SourceType.CALDAV && s.name === 'iCloud'),
    fallback,
    sources.find((s) => s.type === Cal.SourceType.LOCAL),
  ].filter((s, i, list): s is Cal.Source => !!s?.id && list.findIndex((x) => x?.id === s.id) === i);
  let lastError: unknown = new Error('No calendar account on this phone can hold the Roster calendar.');
  for (const source of candidates) {
    try {
      return await Cal.createCalendar({ ...base, sourceId: source.id, source });
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

/** Makes the calendar's events match `items`. Returns how many events it now holds. */
async function writeEvents(cal: Cal.ExpoCalendar, items: Item[]) {
  // EventKit only searches four years at a time, so sync the year behind and three ahead.
  const now = new Date();
  const from = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  const to = new Date(now.getFullYear() + 3, now.getMonth(), now.getDate() - 1);
  const want = new Map(items.filter((i) => i.date >= isoOf(from) && i.date <= isoOf(to)).map((i) => [i.url, i]));
  const total = want.size;
  for (const e of await cal.listEvents(from, to)) {
    const item = e.url ? want.get(e.url) : undefined;
    if (!item) {
      await e.delete();
      continue;
    }
    want.delete(item.url);
    if (!unchanged(e, item)) await e.update(eventFields(item));
  }
  for (const item of want.values()) await cal.createEvent(eventFields(item));
  return total;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

type CalendarSync = {
  support: SyncSupport;
  status: SyncStatus;
  busy: boolean;
  count: number;
  lastSync: number | null;
  error: string | null;
  sessions: boolean;
  deadlines: boolean;
  setSessions: (on: boolean) => void;
  setDeadlines: (on: boolean) => void;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  syncNow: () => void;
};

const Ctx = createContext<CalendarSync | null>(null);

export function CalendarSyncProvider({ children }: { children: React.ReactNode }) {
  const { sessions, tasks, accountId } = useStore();
  const [status, setStatus] = useState<SyncStatus>(support === 'ok' ? 'checking' : 'off');
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(0);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [incSessions, setSessions] = useState(true);
  const [incDeadlines, setDeadlines] = useState(true);

  const items = useMemo(
    () => [
      ...(incSessions ? sessions.map(sessionItem) : []),
      // Your own deadlines; the team's are in Roster.
      ...(incDeadlines ? tasks.filter((t) => !t.done && t.who === accountId).map(taskItem) : []),
    ],
    [sessions, tasks, accountId, incSessions, incDeadlines],
  );
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const syncedRef = useRef<Item[] | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  // One sync at a time. Changes that land mid-sync trigger one more pass at the end.
  const sync = useCallback((create = false): Promise<void> => {
    if (running.current) {
      again.current = true;
      return running.current;
    }
    const run = (async () => {
      setBusy(true);
      try {
        do {
          again.current = false;
          let cal = await findCalendar();
          if (!cal) {
            // Not created yet, or the user deleted it in Calendar: either way sync is off.
            if (!create) {
              setStatus('off');
              return;
            }
            cal = await createCalendar();
          }
          const list = itemsRef.current;
          setCount(await writeEvents(cal, list));
          syncedRef.current = list;
          setStatus('on');
          setLastSync(Date.now());
          setError(null);
        } while (again.current);
      } catch (e) {
        setError(messageOf(e));
        setStatus((s) => (s === 'checking' ? 'off' : s));
      } finally {
        setBusy(false);
        running.current = null;
      }
    })();
    running.current = run;
    return run;
  }, []);

  const check = useCallback(
    () =>
      Cal.getCalendarPermissions()
        .then((p) => (p.granted ? sync() : setStatus(p.canAskAgain ? 'off' : 'denied')))
        .catch((e) => {
          setError(messageOf(e));
          setStatus((s) => (s === 'checking' ? 'off' : s));
        }),
    [sync],
  );

  // On launch and whenever the app comes back to the front, since access or the
  // calendar itself may have changed in Settings or the Calendar app meanwhile.
  useEffect(() => {
    if (support !== 'ok') return;
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, [check]);

  useEffect(() => {
    if (status !== 'on' || syncedRef.current === items) return;
    const t = setTimeout(() => void sync(), 600);
    return () => clearTimeout(t);
  }, [items, status, sync]);

  const connect = useCallback(async () => {
    if (support !== 'ok') return;
    try {
      const p = await Cal.requestCalendarPermissions();
      if (!p.granted) {
        setStatus(p.canAskAgain ? 'off' : 'denied');
        return;
      }
    } catch (e) {
      setError(messageOf(e));
      return;
    }
    // A check already in flight would otherwise swallow this call without creating the calendar.
    await running.current;
    await sync(true);
  }, [sync]);

  const disconnect = useCallback(async () => {
    await running.current;
    try {
      await (await findCalendar())?.delete();
      setStatus('off');
      setCount(0);
      setLastSync(null);
      syncedRef.current = null;
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  const value = useMemo<CalendarSync>(
    () => ({
      support,
      status,
      busy,
      count,
      lastSync,
      error,
      sessions: incSessions,
      deadlines: incDeadlines,
      setSessions,
      setDeadlines,
      connect,
      disconnect,
      syncNow: () => void sync(),
    }),
    [status, busy, count, lastSync, error, incSessions, incDeadlines, connect, disconnect, sync],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCalendarSync() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useCalendarSync must be used inside CalendarSyncProvider');
  return s;
}
