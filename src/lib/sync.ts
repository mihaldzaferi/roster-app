import type { SupabaseClient } from '@supabase/supabase-js';
import { Contact, Data, MANAGER_ID, Session, Song, Studio, Task, Writer } from './data';
import { isoOf } from './dates';

/*
 * The app edits one Data object. Here it's taken apart into one entry per database row
 * ("T:<id>" for a task, "comments:<id>" for a comment on a song...), so two versions of the
 * data can be compared row by row. The resulting changes are what gets written to Supabase,
 * and what undo puts back: only the rows your own edit touched, never a teammate's.
 */

/** A random UUID, for new rows. */
export function newId() {
  const b = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const LINES = ['pub', 'master', 'versions', 'comments'] as const;

/** Gives every line inside a song an id, so it can be compared and saved on its own. */
export function withIds(d: Data): Data {
  for (const g of d.G) for (const k of LINES) for (const item of g[k]) item.id ??= newId();
  return d;
}

export type Kind = 'W' | 'C' | 'P' | 'S' | 'G' | (typeof LINES)[number] | 'T';
type Row = Record<string, unknown>;
type Entry = { kind: Kind; id: string; row: Row };
type Flat = Map<string, Entry>;
export type Change = { kind: Kind; id: string; before?: Row; after?: Row };

export function flatten(d: Data): Flat {
  const f: Flat = new Map();
  const put = (kind: Kind, id: string, row: Row) => f.set(`${kind}:${id}`, { kind, id, row });
  d.W.forEach((w) => put('W', w.id, w));
  // Data saved in a browser before contacts and studios existed has neither.
  (d.C ?? []).forEach((x) => put('C', x.id, x));
  (d.P ?? []).forEach((x) => put('P', x.id, x));
  // A session's song list is derived from the songs, so it isn't stored with the session.
  d.S.forEach(({ songs: _derived, ...s }) => put('S', s.id, s));
  d.G.forEach((g) => {
    const { pub, master, versions, comments, ...song } = g;
    put('G', g.id, song);
    const lines = { pub, master, versions, comments };
    LINES.forEach((k) => lines[k].forEach((item, pos) => put(k, item.id!, { ...item, song: g.id, pos })));
  });
  d.T.forEach((t) => put('T', t.id, t));
  return f;
}

export function unflatten(f: Flat): Data {
  const d: Data = { W: [], S: [], G: [], T: [], C: [], P: [] };
  const songs = new Map<string, Song>();
  const lines: Entry[] = [];
  for (const e of f.values()) {
    if (e.kind === 'W') d.W.push(e.row as Writer);
    else if (e.kind === 'C') d.C.push(e.row as Contact);
    else if (e.kind === 'P') d.P.push(e.row as Studio);
    else if (e.kind === 'S') d.S.push({ ...(e.row as Omit<Session, 'songs'>), songs: [] });
    else if (e.kind === 'T') d.T.push(e.row as Task);
    else if (e.kind === 'G') {
      const g = { ...e.row, pub: [], master: [], versions: [], comments: [] } as unknown as Song;
      songs.set(g.id, g);
      d.G.push(g);
    } else lines.push(e);
  }
  lines.sort((a, b) => (a.row.pos as number) - (b.row.pos as number));
  for (const e of lines) {
    const { song, pos: _pos, ...item } = e.row;
    (songs.get(song as string)?.[e.kind as (typeof LINES)[number]] as Row[] | undefined)?.push(item);
  }
  for (const g of d.G) d.S.find((s) => s.id === g.session)?.songs.push(g.id);
  return d;
}

/** The rows that differ between two versions of the data. */
export function diff(before: Data, after: Data): Change[] {
  const a = flatten(before);
  const b = flatten(after);
  const out: Change[] = [];
  for (const [key, e] of a) {
    const next = b.get(key);
    if (!next) out.push({ kind: e.kind, id: e.id, before: e.row });
    else if (JSON.stringify(e.row) !== JSON.stringify(next.row)) out.push({ kind: e.kind, id: e.id, before: e.row, after: next.row });
  }
  for (const [key, e] of b) if (!a.has(key)) out.push({ kind: e.kind, id: e.id, after: e.row });
  return out;
}

/** Puts one side of some changes onto the current data: 'before' to undo them, 'after' to redo. */
export function apply(base: Data, changes: Change[], side: 'before' | 'after'): Data {
  const f = flatten(base);
  for (const c of changes) {
    const row = c[side];
    if (row) f.set(`${c.kind}:${c.id}`, { kind: c.kind, id: c.id, row });
    else f.delete(`${c.kind}:${c.id}`);
  }
  return unflatten(f);
}

// ---------------------------------------------------------------- Supabase

export type Ctx = { sb: SupabaseClient; workspaceId: string; userId: string; isManager: boolean; me: string | null };

const TABLE: Record<Kind, string> = {
  W: 'writers',
  C: 'contacts',
  P: 'studios',
  S: 'sessions',
  G: 'songs',
  pub: 'song_splits',
  master: 'song_master',
  versions: 'song_versions',
  comments: 'song_comments',
  T: 'tasks',
};

const isWriter = (writerIds: Set<string>, p: unknown) => writerIds.has(p as string);
const orNull = (v: unknown) => (v === undefined || v === '' ? null : v);

/** The database columns for an app row (without id and workspace). */
function columns(kind: Kind, r: Row, writerIds: Set<string>): Row {
  const party = (p: unknown) => (isWriter(writerIds, p) ? { writer_id: p, party: '' } : { writer_id: null, party: p });
  switch (kind) {
    case 'W':
      // `archived` is changed through set_writer_archived(), so only managers can (see push).
      return {
        name: r.name, role: r.role, city: r.city, country: r.country ?? '', pro: r.pro, ipi: r.ipi, email: r.email, phone: r.phone, bio: r.bio, color: r.color,
        releases: r.releases ?? '',
      };
    case 'C':
      return { name: r.name, kind: r.kind, country: r.country, email: r.email, phone: r.phone, notes: r.notes };
    case 'P':
      return { name: r.name, address: r.address, city: r.city, country: r.country };
    case 'S':
      // Who booked it is set by the database (created_by), never sent.
      return {
        date: r.date, writer_ids: r.w, ext: r.ext, artist: r.artist, studio: r.studio, address: r.address ?? '', city: r.city, country: r.country, status: r.status,
        notes: r.notes, start_time: orNull(r.start), end_time: orNull(r.end),
      };
    case 'G':
      return {
        session_id: orNull(r.session),
        title: r.title,
        artist: r.artist,
        date: r.date,
        status: r.status,
        awaiting_feedback: !!r.awaitingFeedback,
        awaiting_version: !!r.awaitingVersion,
        cut_date: orNull(r.cutDate),
        release: orNull(r.release),
        release_date: orNull(r.releaseDate),
        isrc: r.isrc,
        iswc: r.iswc,
      };
    case 'pub':
      return { song_id: r.song, position: r.pos, ...party(r.p), share: r.share };
    case 'master':
      return { song_id: r.song, position: r.pos, ...party(r.p), role: r.role, val: r.val };
    case 'versions':
      return { song_id: r.song, position: r.pos, name: r.n, date: r.d, length: r.len, link: orNull(r.url) };
    case 'comments':
      return { song_id: r.song, body: r.t };
    case 'T': {
      const l = (r.l ?? {}) as { w?: string; a?: string; s?: string; g?: string };
      return {
        type: r.type,
        writer_id: r.type === 'creative' ? r.who : null,
        vis: orNull(r.vis),
        title: r.title,
        details: r.details ?? '',
        due: r.due,
        prio: r.prio,
        done: r.done,
        link_writer: orNull(l.w),
        link_artist: orNull(l.a),
        link_session: orNull(l.s),
        link_song: orNull(l.g),
      };
    }
  }
}

const INSERT_ORDER: Kind[] = ['W', 'C', 'P', 'S', 'G', 'pub', 'master', 'versions', 'comments', 'T'];
const isLine = (k: Kind): k is (typeof LINES)[number] => (LINES as readonly string[]).includes(k);

/** Writes changes to Supabase: new rows parents-first, then edits, then removals children-first. */
export async function push(ctx: Ctx, changes: Change[], data: Data) {
  const { sb, workspaceId } = ctx;
  const writerIds = new Set(data.W.map((w) => w.id));
  for (const c of changes) if (c.kind === 'W' && c.before) writerIds.add(c.id);
  const check = ({ error }: { error: { message: string } | null }) => {
    if (error) throw new Error(error.message);
  };
  // Access rules make a forbidden edit change no rows rather than fail, so count them.
  const changedOne = (res: { error: { message: string } | null; data: unknown[] | null }) => {
    check(res);
    if (!res.data?.length) throw new Error('you don’t have permission to change that');
  };
  const rank = (c: Change) => INSERT_ORDER.indexOf(c.kind);

  const added = changes.filter((c) => !c.before).sort((a, b) => rank(a) - rank(b));
  for (const c of added) {
    const row: Row = { id: c.id, workspace_id: workspaceId, ...columns(c.kind, c.after!, writerIds) };
    if (c.kind === 'comments') row.author_writer = ctx.isManager ? null : ctx.me;
    check(await sb.from(TABLE[c.kind]).insert(row));
    if (c.kind === 'pub' && ctx.isManager) {
      check(await sb.from('split_publishers').upsert({ split_id: c.id, workspace_id: workspaceId, publisher: c.after!.pub ?? '' }));
    }
  }

  for (const c of changes.filter((x) => x.before && x.after)) {
    const was = columns(c.kind, c.before!, writerIds);
    const now = columns(c.kind, c.after!, writerIds);
    const changed = Object.fromEntries(Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k])));
    if (Object.keys(changed).length) changedOne(await sb.from(TABLE[c.kind]).update(changed).eq('id', c.id).select('id'));
    if (c.kind === 'W' && !!c.before!.archived !== !!c.after!.archived) {
      check(await sb.rpc('set_writer_archived', { writer: c.id, archive: !!c.after!.archived }));
    }
    if (c.kind === 'pub' && ctx.isManager && c.before!.pub !== c.after!.pub) {
      check(await sb.from('split_publishers').upsert({ split_id: c.id, workspace_id: workspaceId, publisher: c.after!.pub ?? '' }));
    }
  }

  // A deleted song takes its splits, versions and comments with it (even comments you couldn't
  // remove on their own), so only the song itself is deleted.
  const goneSongs = new Set(changes.filter((c) => c.kind === 'G' && !c.after).map((c) => c.id));
  const removed = changes
    .filter((c) => !c.after && !(isLine(c.kind) && goneSongs.has(c.before!.song as string)))
    .sort((a, b) => rank(b) - rank(a));
  for (const c of removed) changedOne(await sb.from(TABLE[c.kind]).delete().eq('id', c.id).select('id'));
}

// Rows as PostgREST returns them; their columns are listed in the migration.
type DbRow = Record<string, any>;

/** Someone with a login to the workspace, from member_directory(). Writers see only the staff. */
export type Person = { userId: string; email: string; name: string; role: 'admin' | 'manager' | 'publisher' | 'writer'; writerId: string | null };
/** An invite link that hasn't been used yet. */
export type Invite = { token: string; role: Person['role']; email: string; writerId: string | null; createdAt: string };

/** Everything in the workspace the signed-in person may see, shaped as the app's Data. */
export async function load(ctx: Ctx): Promise<{ data: Data; photos: Record<string, string>; managerName: string; people: Person[]; invites: Invite[] }> {
  const { sb, workspaceId: ws } = ctx;
  const get = async (table: string, order?: string) => {
    let q = sb.from(table).select('*').eq('workspace_id', ws);
    if (order) q = q.order(order);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as DbRow[];
  };
  const directory = async () => {
    const { data, error } = await sb.rpc('member_directory', { ws });
    if (error) throw new Error(error.message);
    return (data ?? []) as DbRow[];
  };
  const [writers, members, sessions, songs, splits, publishers, master, versions, comments, tasks, contacts, studios, staff, invites] = await Promise.all([
    get('writers', 'name'),
    get('members'),
    get('sessions', 'date'),
    get('songs', 'date'),
    get('song_splits', 'position'),
    get('split_publishers'),
    get('song_master', 'position'),
    get('song_versions', 'position'),
    get('song_comments', 'created_at'),
    get('tasks', 'created_at'),
    // Contacts are the managers' own; for a writer these come back empty.
    get('contacts', 'name'),
    get('studios', 'name'),
    directory(),
    ctx.isManager ? get('invites', 'created_at') : Promise.resolve([] as DbRow[]),
  ]);

  const nameOf = new Map(writers.map((w) => [w.id, w.name as string]));
  const writerOfUser = new Map(writers.filter((w) => w.user_id).map((w) => [w.user_id, w.id as string]));
  const publisherOf = new Map(publishers.map((p) => [p.split_id, p.publisher as string]));
  const some = <T>(v: T | null) => (v === null ? undefined : v);
  const bySong = (rows: DbRow[]) => {
    const m = new Map<string, DbRow[]>();
    rows.forEach((r) => m.set(r.song_id, [...(m.get(r.song_id) ?? []), r]));
    return m;
  };
  const splitsOf = bySong(splits);
  const masterOf = bySong(master);
  const versionsOf = bySong(versions);
  const commentsOf = bySong(comments);
  const party = (r: DbRow) => (r.writer_id ?? r.party) as string;
  const people: Person[] = staff.map((p) => ({ userId: p.user_id, email: p.email ?? '', name: p.name ?? '', role: p.role, writerId: p.writer_id }));
  const personByUser = new Map(people.map((p) => [p.userId, p]));
  /** A login as the app names people: a writer's id, 'mgr' for yourself as a manager, otherwise the user id. */
  const personOf = (userId: string | null) =>
    !userId ? undefined : (writerOfUser.get(userId) ?? (userId === ctx.userId && ctx.isManager ? MANAGER_ID : userId));
  // Your own comments as a manager are signed "Manager" (shown with your name); a colleague's with theirs.
  const commenter = (c: DbRow) => {
    if (c.author_writer) return nameOf.get(c.author_writer) ?? 'Writer';
    const p = personByUser.get(c.author_user);
    return c.author_user === ctx.userId || !p ? 'Manager' : p.name || p.email || 'Manager';
  };

  const data: Data = {
    W: writers.map((w) => ({
      id: w.id, name: w.name, role: w.role, city: w.city, country: w.country ?? '', pro: w.pro, color: w.color, email: w.email, phone: w.phone, ipi: w.ipi, bio: w.bio,
      releases: w.releases || undefined, archived: w.archived || undefined,
      joined: !!w.user_id,
    })),
    S: sessions.map((s) => ({
      id: s.id, date: s.date, w: s.writer_ids, ext: s.ext, artist: s.artist, studio: s.studio, city: s.city, country: s.country, status: s.status, notes: s.notes,
      start: some(s.start_time), end: some(s.end_time), address: s.address || undefined, by: personOf(s.created_by),
      songs: songs.filter((g) => g.session_id === s.id).map((g) => g.id),
    })),
    G: songs.map((g) => ({
      id: g.id,
      title: g.title,
      artist: g.artist,
      session: g.session_id ?? '',
      date: g.date,
      status: g.status,
      awaitingFeedback: g.awaiting_feedback || undefined,
      awaitingVersion: g.awaiting_version || undefined,
      cutDate: some(g.cut_date),
      release: some(g.release),
      releaseDate: some(g.release_date),
      isrc: g.isrc,
      iswc: g.iswc,
      pub: (splitsOf.get(g.id) ?? []).map((p) => ({ id: p.id, p: party(p), share: Number(p.share), pub: publisherOf.get(p.id) ?? '' })),
      master: (masterOf.get(g.id) ?? []).map((m) => ({ id: m.id, p: party(m), role: m.role, val: m.val })),
      versions: (versionsOf.get(g.id) ?? []).map((v) => ({ id: v.id, n: v.name, d: v.date, len: v.length, url: some(v.link) })),
      comments: (commentsOf.get(g.id) ?? []).map((c) => ({
        id: c.id,
        by: commenter(c),
        d: isoOf(new Date(c.created_at)),
        t: c.body,
      })),
    })),
    T: tasks.map((t) => {
      const l: Task['l'] = {};
      if (t.link_writer) l.w = t.link_writer;
      if (t.link_artist) l.a = t.link_artist;
      if (t.link_session) l.s = t.link_session;
      if (t.link_song) l.g = t.link_song;
      return {
        id: t.id, type: t.type, title: t.title, details: t.details || undefined, who: t.type === 'internal' ? MANAGER_ID : t.writer_id, due: t.due, prio: t.prio, done: t.done, l,
        by: writerOfUser.get(t.owner), vis: some(t.vis), owner: personOf(t.owner),
      };
    }),
    C: contacts.map((x) => ({ id: x.id, name: x.name, kind: x.kind, country: x.country, email: x.email, phone: x.phone, notes: x.notes })),
    P: studios.map((x) => ({ id: x.id, name: x.name, address: x.address, city: x.city, country: x.country })),
  };

  const photos: Record<string, string> = {};
  writers.forEach((w) => w.photo_url && (photos[w.id] = w.photo_url));
  // The manager is the signed-in manager themselves, or for a writer the workspace admin.
  const managerRow = members.find((m) => m.user_id === ctx.userId && m.role !== 'writer') ?? members.find((m) => m.role === 'admin');
  if (managerRow?.photo_url) photos[MANAGER_ID] = managerRow.photo_url;
  members.forEach((m) => m.photo_url && !m.writer_id && m.user_id !== ctx.userId && (photos[m.user_id] = m.photo_url));
  const pending: Invite[] = invites.map((i) => ({ token: i.token, role: i.role ?? 'writer', email: i.email ?? '', writerId: i.writer_id, createdAt: i.created_at }));
  return { data, photos, managerName: managerRow?.name ?? '', people, invites: pending };
}

/** Tables whose changes should refresh what's on screen. */
export const LIVE_TABLES = [
  'writers', 'members', 'sessions', 'songs', 'song_splits', 'split_publishers', 'song_master', 'song_versions', 'song_comments', 'tasks', 'contacts', 'studios',
];
