import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Account, useAccount } from './auth';
import { Data, MANAGER_ID, Role, Session, Song, Task, canSeeTask, makeInitialData, nameOf, syncManagerName, syncPeople, syncWriters } from './data';
import { todayIso } from './dates';
import { APP_URL, BACKEND, SUPABASE_URL, supabase } from './supabase';
import { Change, Invite, Person, Ctx as SyncCtx, LIVE_TABLES, apply, diff, load, newId as uuid, push, withIds } from './sync';

export type { Invite, Person };
export type StaffRole = Exclude<Person['role'], 'writer'>;

/** `chime` plays the app's signature sound with the message, for notifications that something was sent or saved. */
type ToastState = { key: number; msg: string; undo: boolean; chime: boolean } | null;

/**
 * Without a backend, the web version keeps its data in the browser between visits; the phone
 * app starts fresh. With the backend, data lives in Supabase and only preferences stay local.
 */
export const SAVES_LOCALLY = Platform.OS === 'web' && !BACKEND;
const SAVE_KEY = 'roster:v1';
const PREFS_KEY = 'roster:prefs';
type Saved = { data: Data; role: Role; photos: Record<string, string>; sound: boolean; managerName: string };

function readJson<T>(key: string): Partial<T> {
  if (Platform.OS !== 'web') return {};
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}');
  } catch {
    return {};
  }
}

function loadSaved(): Partial<Saved> {
  if (!SAVES_LOCALLY) return BACKEND ? readJson<Saved>(PREFS_KEY) : {};
  const saved = readJson<Saved>(SAVE_KEY);
  // Saved before writers became editable, or before contacts and studios
  if (saved.data && !saved.data.W) saved.data.W = makeInitialData().W;
  if (saved.data && !saved.data.C) saved.data.C = makeInitialData().C;
  if (saved.data && !saved.data.P) saved.data.P = [];
  return saved;
}

const EMPTY: Data = { W: [], S: [], G: [], T: [], C: [], P: [] };

/** Without the backend there are no other logins, so Team & access shows an example colleague. */
const EXAMPLE_PEOPLE: Person[] = [{ userId: 'example-assistant', email: 'assistant@example.com', name: 'Assistant (example)', role: 'manager', writerId: null }];

type Store = {
  data: Data;
  today: string;
  role: Role;
  me: string;
  isManager: boolean;
  /** The signed-in account's id: 'mgr' for the manager, the writer's id otherwise. */
  accountId: string;
  /** Admins also invite colleagues and change their roles. Offline, you're the admin. */
  isAdmin: boolean;
  /** Your role in the workspace: admin, manager, publisher or writer. */
  accountRole: Person['role'];
  /** Logins in the workspace (managers see everyone, writers the staff). */
  people: Person[];
  /** Invite links not used yet (managers only). */
  invites: Invite[];
  photos: Record<string, string>;
  /** The manager's own name, or '' until they set one. */
  managerName: string;
  sound: boolean;
  toast: ToastState;
  /** Data comes from Supabase (signed in) rather than the built-in example data. */
  backend: boolean;
  account: Account | null;
  /** Still fetching the workspace for the first time. */
  loading: boolean;
  // visibility
  sessions: Session[];
  songs: Song[];
  tasks: Task[];
  // actions
  setRole: (r: Role) => void;
  setPhoto: (id: string, uri: string) => void;
  setManagerName: (name: string) => void;
  setSound: (on: boolean) => void;
  showToast: (msg: string, undo?: boolean, chime?: boolean) => void;
  hideToast: () => void;
  /** Changes the data. A `permanent` change (deleting a writer) can't be undone. */
  mutate: (label: string, fn: (d: Data) => void, toastMsg?: string, chime?: boolean, permanent?: boolean) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  getSession: (id?: string) => Session | undefined;
  getSong: (id?: string) => Song | undefined;
  /** Puts the example data back: locally, or in the demo workspace. */
  resetData: () => void;
  /** A link that lets a writer sign up and join as that writer. */
  createInvite: (writerId: string) => Promise<string>;
  /** Your private calendar subscription link (https). `renew` replaces it, cutting off the old one. */
  calendarFeed: (renew?: boolean) => Promise<string>;
  /** A link that lets a colleague sign up and join with `role`. Admins only. */
  inviteColleague: (role: StaffRole, email: string) => Promise<string>;
  /** The address an invite token opens. */
  inviteLink: (token: string) => string;
  withdrawInvite: (token: string) => Promise<void>;
  setMemberRole: (userId: string, role: StaffRole) => Promise<void>;
  removeMember: (userId: string) => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

/** The address that opens an invite: the app's own address with the token. */
function inviteLink(token: string) {
  const origin = APP_URL || (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '');
  return `${origin}/?invite=${token}`;
}
const clone = (d: Data): Data => JSON.parse(JSON.stringify(d));
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  const [saved] = useState(loadSaved);
  const [data, setData] = useState<Data>(() => withIds(BACKEND ? clone(EMPTY) : (saved.data ?? makeInitialData())));
  const [role, setRoleState] = useState<Role>(saved.role ?? 'manager');
  const [photos, setPhotos] = useState<Record<string, string>>(BACKEND ? {} : (saved.photos ?? {}));
  const [managerName, setManagerNameState] = useState(BACKEND ? '' : (saved.managerName ?? ''));
  const [sound, setSound] = useState(saved.sound ?? true);
  const [toast, setToast] = useState<ToastState>(null);
  const [loading, setLoading] = useState(!!account);
  const [people, setPeople] = useState<Person[]>(BACKEND ? [] : EXAMPLE_PEOPLE);
  const [invites, setInvites] = useState<Invite[]>([]);
  const past = useRef<{ label: string; changes: Change[] }[]>([]);
  const future = useRef<{ label: string; changes: Change[] }[]>([]);
  const [, force] = useState(0);
  const dataRef = useRef(data);
  dataRef.current = data;

  const signedInRole: Role | null = account ? (account.role === 'writer' ? 'writer' : 'manager') : null;
  const me = account ? (account.writerId ?? '') : 'w1';
  const isManager = (signedInRole ?? role) === 'manager';
  const today = todayIso();

  // Lookups like nameOf() read the module-level writer list, so keep it in step with the data.
  syncWriters(data.W);
  syncManagerName(managerName);
  syncPeople(people.map((p) => ({ id: p.userId, name: p.name, email: p.email })));

  // What the sync layer needs to read and write this workspace as this person.
  const sync = useMemo<SyncCtx | null>(
    () =>
      account && supabase
        ? { sb: supabase, workspaceId: account.workspaceId, userId: account.userId, isManager: account.role !== 'writer', me: account.writerId }
        : null,
    // The account object is rebuilt on every sign-in event; these are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [account?.workspaceId, account?.userId, account?.role, account?.writerId],
  );

  const showToast = useCallback(
    (msg: string, undo = false, chime = false) => setToast({ key: Date.now(), msg, undo, chime }),
    [],
  );
  const hideToast = useCallback(() => setToast(null), []);

  // Writes run one after another, and a refresh waits for the writes before it.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reload = useCallback(async () => {
    if (!sync) return;
    const fresh = await load(sync);
    setData(withIds(fresh.data));
    setPhotos(fresh.photos);
    setManagerNameState(fresh.managerName);
    setPeople(fresh.people);
    setInvites(fresh.invites);
    setLoading(false);
  }, [sync]);

  const scheduleReload = useCallback(() => {
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => {
      queue.current = queue.current.then(reload).catch((e) => showToast(`Couldn’t refresh: ${errorText(e)}`));
    }, 400);
  }, [reload, showToast]);

  /** Shows the new data straight away and saves the difference in the background. */
  const commit = useCallback(
    (next: Data) => {
      const changes = diff(dataRef.current, next);
      dataRef.current = next;
      setData(next);
      force((n) => n + 1);
      if (sync && changes.length) {
        queue.current = queue.current
          .then(() => push(sync, changes, next))
          .catch((e) => {
            showToast(`Couldn’t save that change: ${errorText(e)}`);
            scheduleReload();
          });
      }
      return changes;
    },
    [sync, showToast, scheduleReload],
  );

  const mutate = useCallback(
    (label: string, fn: (d: Data) => void, toastMsg?: string, chime = false, permanent = false) => {
      const next = withIds(clone(dataRef.current));
      fn(next);
      const changes = commit(withIds(next));
      if (!changes.length) return;
      if (permanent) {
        // Older steps may refer to what's now gone, so they can't be undone either.
        past.current = [];
      } else {
        past.current.push({ label, changes });
        if (past.current.length > 60) past.current.shift();
      }
      future.current = [];
      if (toastMsg) showToast(toastMsg, !permanent, chime);
    },
    [commit, showToast],
  );

  // Undo puts back only what that edit changed, so a teammate's work since then stays.
  const undo = useCallback(() => {
    const h = past.current.pop();
    if (!h) return showToast('Nothing to undo');
    commit(apply(dataRef.current, h.changes, 'before'));
    future.current.push(h);
    showToast(`Undone: ${h.label}`);
  }, [commit, showToast]);

  const redo = useCallback(() => {
    const h = future.current.pop();
    if (!h) return showToast('Nothing to redo');
    commit(apply(dataRef.current, h.changes, 'after'));
    past.current.push(h);
    showToast(`Redone: ${h.label}`);
  }, [commit, showToast]);

  // First load, then live: any change in the workspace (by anyone) refreshes what's on screen.
  useEffect(() => {
    if (!sync) return;
    queue.current = queue.current.then(reload).catch((e) => {
      setLoading(false);
      showToast(`Couldn’t load your workspace: ${errorText(e)}`);
    });
    const channel = sync.sb.channel(`workspace:${sync.workspaceId}`);
    for (const table of LIVE_TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `workspace_id=eq.${sync.workspaceId}` }, scheduleReload);
      // Removals can't be filtered by workspace, so any removal is a cue to check.
      channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, scheduleReload);
    }
    channel.subscribe();
    return () => {
      clearTimeout(reloadTimer.current);
      void sync.sb.removeChannel(channel);
    };
  }, [sync, reload, scheduleReload, showToast]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      if (SAVES_LOCALLY) localStorage.setItem(SAVE_KEY, JSON.stringify({ data, role, photos, sound, managerName } satisfies Saved));
      else if (BACKEND) localStorage.setItem(PREFS_KEY, JSON.stringify({ sound }));
    } catch {
      // private browsing or storage full: the page still works, it just won't remember
    }
  }, [data, role, photos, sound, managerName]);

  // Cmd+Z / Ctrl+Z when running on web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const setRole = useCallback(
    (r: Role) => {
      setRoleState(r);
      showToast(r === 'manager' ? 'Viewing as Manager' : `Viewing as writer: ${nameOf(me)}`);
    },
    [showToast, me],
  );

  const setPhoto = useCallback(
    (id: string, uri: string) => {
      setPhotos((p) => ({ ...p, [id]: uri }));
      if (!sync) return;
      queue.current = queue.current
        .then(async () => {
          const body = await (await fetch(uri)).arrayBuffer();
          const path = `${sync.workspaceId}/${id === MANAGER_ID ? `user-${sync.userId}` : id}-${Date.now()}.jpg`;
          const bucket = sync.sb.storage.from('avatars');
          const up = await bucket.upload(path, body, { contentType: 'image/jpeg', upsert: true });
          if (up.error) throw up.error;
          const url = bucket.getPublicUrl(path).data.publicUrl;
          const saved =
            id === MANAGER_ID
              ? await sync.sb.from('members').update({ photo_url: url }).eq('workspace_id', sync.workspaceId).eq('user_id', sync.userId)
              : await sync.sb.from('writers').update({ photo_url: url }).eq('id', id);
          if (saved.error) throw saved.error;
        })
        .catch((e) => showToast(`Couldn’t save the photo: ${errorText(e)}`));
    },
    [sync, showToast],
  );

  const setManagerName = useCallback(
    (name: string) => {
      setManagerNameState(name);
      if (!sync) return;
      queue.current = queue.current
        .then(async () => {
          const { error } = await sync.sb.from('members').update({ name: name || null }).eq('workspace_id', sync.workspaceId).eq('user_id', sync.userId);
          if (error) throw error;
        })
        .catch((e) => showToast(`Couldn’t save your name: ${errorText(e)}`));
    },
    [sync, showToast],
  );

  const resetData = useCallback(() => {
    if (!sync) {
      mutate('reset data', (d) => Object.assign(d, withIds(makeInitialData())), 'Example data restored');
      return;
    }
    queue.current = queue.current
      .then(async () => {
        const { error } = await sync.sb.rpc('reset_demo');
        if (error) throw error;
        past.current = [];
        future.current = [];
        await reload();
        showToast('Demo data restored', false, true);
      })
      .catch((e) => showToast(errorText(e)));
  }, [sync, mutate, reload, showToast]);

  const createInvite = useCallback(
    async (writerId: string) => {
      if (!sync) throw new Error('Invites need the backend');
      await queue.current;
      const { data: row, error } = await sync.sb
        .from('invites')
        .insert({ workspace_id: sync.workspaceId, writer_id: writerId })
        .select('token')
        .single();
      if (error) throw error;
      return inviteLink(row.token);
    },
    [sync],
  );

  /** Runs a team change on the server, then reloads so the list shows it. */
  const teamCall = useCallback(
    async (call: (ctx: SyncCtx) => PromiseLike<{ error: { message: string } | null }>) => {
      if (!sync) throw new Error('This needs the online version');
      await queue.current;
      const { error } = await call(sync);
      if (error) throw new Error(error.message);
      await reload();
    },
    [sync, reload],
  );

  const inviteColleague = useCallback(
    async (role: StaffRole, email: string) => {
      if (!sync) throw new Error('Invites need the online version, where people sign in');
      await queue.current;
      const { data: row, error } = await sync.sb
        .from('invites')
        .insert({ workspace_id: sync.workspaceId, role, email: email.trim() })
        .select('token')
        .single();
      if (error) throw error;
      await reload();
      return inviteLink(row.token);
    },
    [sync, reload],
  );

  const withdrawInvite = useCallback(
    (token: string) => teamCall((x) => x.sb.from('invites').delete().eq('token', token)),
    [teamCall],
  );

  const setMemberRole = useCallback(
    async (userId: string, role: StaffRole) => {
      if (!sync) return setPeople((list) => list.map((p) => (p.userId === userId ? { ...p, role } : p)));
      await teamCall((x) => x.sb.rpc('set_member_role', { ws: x.workspaceId, member: userId, new_role: role }));
    },
    [sync, teamCall],
  );

  const removeMember = useCallback(
    async (userId: string) => {
      if (!sync) return setPeople((list) => list.filter((p) => p.userId !== userId));
      await teamCall((x) => x.sb.rpc('remove_member', { ws: x.workspaceId, member: userId }));
    },
    [sync, teamCall],
  );

  const calendarFeed = useCallback(
    async (renew = false) => {
      if (!sync) throw new Error('Calendar links need the backend');
      const { data: token, error } = await sync.sb.rpc('my_calendar_feed', { ws: sync.workspaceId, renew });
      if (error) throw error;
      return `${SUPABASE_URL}/functions/v1/calendar/${token}.ics`;
    },
    [sync],
  );

  const value = useMemo<Store>(() => {
    const sessions = isManager ? data.S : data.S.filter((s) => s.w.includes(me));
    const songs = isManager ? data.G : data.G.filter((g) => g.pub.some((p) => p.p === me));
    const tasks = data.T.filter((t) => canSeeTask(t, isManager, me));
    const accountRole: Person['role'] = account ? account.role : isManager ? 'admin' : 'writer';
    return {
      data,
      today,
      role: signedInRole ?? role,
      me,
      isManager,
      accountId: isManager ? MANAGER_ID : me,
      isAdmin: accountRole === 'admin',
      accountRole,
      people,
      invites,
      photos,
      managerName,
      sound,
      toast,
      backend: !!sync,
      account,
      loading,
      sessions,
      songs,
      tasks,
      setRole,
      setPhoto,
      setManagerName,
      setSound,
      showToast,
      hideToast,
      mutate,
      undo,
      redo,
      canUndo: past.current.length > 0,
      getSession: (id) => data.S.find((s) => s.id === id),
      getSong: (id) => data.G.find((g) => g.id === id),
      resetData,
      createInvite,
      calendarFeed,
      inviteColleague,
      inviteLink,
      withdrawInvite,
      setMemberRole,
      removeMember,
    };
  }, [
    data, today, role, signedInRole, me, isManager, people, invites, photos, managerName, sound, toast, sync, account, loading, setRole, setPhoto, setManagerName,
    showToast, hideToast, mutate, undo, redo, resetData, createInvite, calendarFeed, inviteColleague, withdrawInvite, setMemberRole, removeMember,
  ]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

/** A new row id. The prefix is ignored; ids are UUIDs so they can go straight into the database. */
export const newId = (_prefix?: string) => uuid();
