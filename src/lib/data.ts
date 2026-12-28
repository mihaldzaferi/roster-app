import { addDays, days, todayIso } from './dates';

export type Role = 'manager' | 'writer';
export const MANAGER_ID = 'mgr';

export type Writer = {
  id: string;
  name: string;
  role: string;
  city: string;
  pro: string;
  /** Where they're from. */
  country?: string;
  color: string;
  email: string;
  phone: string;
  ipi: string;
  bio: string;
  /** Links to their releases (Spotify, playlists…), one per line. */
  releases?: string;
  /** Taken off the roster: hidden from lists and pickers, and no longer able to sign in. Their songs keep their name. */
  archived?: boolean;
  /** With the backend: whether the writer has signed in to the workspace yet. */
  joined?: boolean;
};

export const SESSION_STATUSES = ['Planned', 'Confirmed', 'Hold', 'Completed', 'Needs follow-up', 'Needs booking'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const SONG_STATUSES = ['Idea', 'Demo', 'Pitched', 'Hold', 'Cut', 'Released'] as const;
export type SongStatus = (typeof SONG_STATUSES)[number];

export type Session = {
  id: string;
  date: string;
  w: string[];
  ext: string[];
  artist: string;
  studio: string;
  city: string;
  country: string;
  status: SessionStatus;
  notes: string;
  songs: string[];
  /** Start and end time as "HH:MM", if set. */
  start?: string;
  end?: string;
  /** The studio's street address, when it's known. */
  address?: string;
  /** Who booked it: 'mgr' for you as the manager, a writer's id, or a colleague's user id. */
  by?: string;
};

// Lines inside a song. The id is set when the line is created (see withIds in sync.ts).
export type Split = { id?: string; p: string; share: number; pub: string };
export type MasterLine = { id?: string; p: string; role: string; val: string };
/** An audio version. `url` is a link to where the file lives (Dropbox, Drive, SoundCloud…). */
export type Version = { id?: string; n: string; d: string; len: string; url?: string };
export type Comment = { id?: string; by: string; d: string; t: string };

export type Song = {
  id: string;
  title: string;
  artist: string;
  session: string;
  date: string;
  status: SongStatus;
  awaitingFeedback?: boolean;
  awaitingVersion?: boolean;
  cutDate?: string;
  release?: string;
  releaseDate?: string;
  isrc: string;
  iswc: string;
  pub: Split[];
  master: MasterLine[];
  versions: Version[];
  comments: Comment[];
};

export type TaskType = 'internal' | 'creative';
export type Priority = 'High' | 'Medium' | 'Low';
export type TaskLinks = { w?: string; a?: string; s?: string; g?: string };
export type Task = {
  id: string;
  type: TaskType;
  title: string;
  /** Notes under the title: what exactly to do, links, context. */
  details?: string;
  who: string;
  due: string;
  prio: Priority;
  done: boolean;
  l: TaskLinks;
  /** Who made it, when a writer made it themselves. Missing on the manager's tasks. */
  by?: string;
  /** Whoever made it, for "Created by": 'mgr' for you, a writer's id, or a colleague's user id. */
  owner?: string;
  /** A writer's own task: 'private' is only for them, 'team' is shared with their manager. */
  vis?: 'private' | 'team';
};

/**
 * Someone who isn't on the roster: an artist, or a writer or producer from outside who took part
 * in a session. Sessions and songs name them, so they're matched by name.
 */
export type Contact = { id: string; name: string; kind: string; country: string; email: string; phone: string; notes: string };
export const CONTACT_KINDS = ['Artist', 'Writer', 'Producer', 'Writer / Producer', 'Other'] as const;

/** A studio used before, offered when booking a session. */
export type Studio = { id: string; name: string; address: string; city: string; country: string };

/** S sessions, G songs, T tasks, W writers, C contacts, P places (studios). */
export type Data = { S: Session[]; G: Song[]; T: Task[]; W: Writer[]; C: Contact[]; P: Studio[] };

/** Whether the signed-in person sees a task: managers see all but writers' private tasks, writers see their own. */
export const canSeeTask = (t: Task, isManager: boolean, me: string) =>
  isManager ? t.vis !== 'private' : t.type === 'creative' && t.who === me;

/** Managers change any task they see; writers the tasks they made themselves. */
export const canEditTask = (t: Task, isManager: boolean, me: string) =>
  isManager ? canSeeTask(t, true, me) : t.type === 'creative' && t.who === me && t.by === me;

/* All names, artists, contact details and numbers are fictional example data. */
const EXAMPLE_WRITERS: Writer[] = [
  { id: 'w1', name: 'Brage Solberg', role: 'Producer / Writer', city: 'Oslo', country: 'Norway', pro: 'TONO', color: '#4b3fd1', email: 'brage@example.com', phone: '+47 400 00 101', ipi: '00000000101', bio: 'Pop and electronic. Strong on tracks and hooks.' },
  { id: 'w2', name: 'Emma Lind', role: 'Topliner', city: 'Oslo', country: 'Norway', pro: 'TONO', color: '#1d855a', email: 'emma@example.com', phone: '+47 400 00 102', ipi: '00000000102', bio: 'Melodies and lyrics, mostly pop and R&B.' },
  { id: 'w3', name: 'Jonas Berg', role: 'Producer', city: 'Bergen', country: 'Norway', pro: 'TONO', color: '#c2410c', email: 'jonas@example.com', phone: '+47 400 00 103', ipi: '00000000103', bio: 'Indie and alt-pop producer with his own studio.' },
  { id: 'w4', name: 'Sara Holm', role: 'Writer', city: 'Stockholm', country: 'Sweden', pro: 'STIM', color: '#0e7490', email: 'sara@example.com', phone: '+46 70 000 01 04', ipi: '00000000104', bio: 'Lyricist. Often works with Swedish labels.' },
  { id: 'w5', name: 'Adrian Kaya', role: 'Producer / Writer', city: 'Oslo', country: 'Norway', pro: 'TONO', color: '#9d174d', email: 'adrian@example.com', phone: '+47 400 00 105', ipi: '00000000105', bio: 'Hip-hop and pop. Fast at turning ideas into demos.' },
  { id: 'w6', name: 'Nora Vik', role: 'Topliner', city: 'Oslo', country: 'Norway', pro: 'TONO', color: '#7a3fb0', email: 'nora@example.com', phone: '+47 400 00 106', ipi: '00000000106', bio: 'Singer and topliner. Writes in English and Norwegian.' },
];

/**
 * The writers on the roster. Writers can be edited, so this list lives in the store's data;
 * the store copies it in here (see syncWriters) so lookups like nameOf() see the edits.
 */
export const WRITERS: Writer[] = EXAMPLE_WRITERS.map((w) => ({ ...w }));
/** The writers still on the roster (not archived): the ones lists and pickers offer. */
export const ROSTER: Writer[] = [...WRITERS];

export function syncWriters(list: Writer[]) {
  if (WRITERS.length === list.length && WRITERS.every((w, i) => w === list[i])) return;
  WRITERS.splice(0, WRITERS.length, ...list);
  ROSTER.splice(0, ROSTER.length, ...list.filter((w) => !w.archived));
}

/** The manager's own name, once they've set one (Profile). Until then they show as "Manager". */
const manager = { name: '' };
export function syncManagerName(name: string) {
  manager.name = name;
}

export const ARTISTS = ['Artist X', 'Mira Sol', 'Kestrel', 'Nordlys', 'Ivy Moon'];

/** The performing rights organisations a writer can belong to. */
export const PROS = ['TONO', 'STIM', 'KODA'];

/** Ready-made task names, in alphabetical order. Any other name can still be typed. */
export const TASK_SUGGESTIONS = ['Book Session', 'Follow-up', 'Register Song(s) in TONO', 'Send Contract', 'Send Demo', 'Send Invoice'];

/** Countries offered first when filling in where someone is from. */
export const COUNTRIES = ['Norway', 'Sweden', 'Denmark', 'Finland', 'Iceland', 'UK', 'USA', 'Germany', 'Netherlands', 'France', 'Canada', 'Australia'];

/** Artists already in a workspace's sessions and songs, plus `extra`, for picking quickly. */
export const artistsIn = (d: Data, extra: string[] = []) =>
  Array.from(new Set([...extra, ...d.S.map((s) => s.artist), ...d.G.map((g) => g.artist)].filter(Boolean))).sort();

/** Avatar colours for new writers, picked in turn. */
export const WRITER_COLORS = ['#4b3fd1', '#1d855a', '#c2410c', '#0e7490', '#9d174d', '#7a3fb0', '#a16207', '#be123c'];
const PUB = 'Own catalogue';

/** The example data is written around this date and shifted so it always sits around today. */
export const BASE = '2026-09-30';

/** The example data as written, before shifting. Also the source of the database's demo workspace (scripts/gen-demo-seed.mjs). */
export const RAW: Data = {
  S: [
    { id: 's15', date: '2026-05-20', w: ['w5'], ext: [], artist: 'Artist X', studio: 'Studio Nord', city: 'Oslo', country: 'Norway', status: 'Completed', notes: '', songs: [] },
    { id: 's14', date: '2026-06-18', w: ['w1'], ext: ['Liam Carter'], artist: 'Kestrel', studio: 'Kore Studios', city: 'London', country: 'UK', status: 'Completed', notes: 'Great chemistry with Liam. Rebook.', songs: ['g8'] },
    { id: 's13', date: '2026-07-08', w: ['w2', 'w6'], ext: [], artist: 'Mira Sol', studio: 'Studio Nord', city: 'Oslo', country: 'Norway', status: 'Completed', notes: '', songs: ['g7'] },
    { id: 's1', date: '2026-08-12', w: ['w1', 'w2'], ext: [], artist: 'Mira Sol', studio: 'Studio Nord', city: 'Oslo', country: 'Norway', status: 'Completed', notes: 'Artist wants something more upbeat for the single.', songs: ['g1'], start: '12:00', end: '18:00' },
    { id: 's2', date: '2026-08-20', w: ['w4', 'w3'], ext: [], artist: 'Kestrel', studio: 'Atlantis', city: 'Stockholm', country: 'Sweden', status: 'Completed', notes: '', songs: ['g2'] },
    { id: 's3', date: '2026-09-03', w: ['w1'], ext: ['Freja Dahl'], artist: 'Nordlys', studio: 'Sweet Silence', city: 'Copenhagen', country: 'Denmark', status: 'Completed', notes: 'Label A&R present. Liked the chorus.', songs: ['g3'], start: '11:00', end: '17:00' },
    { id: 's4', date: '2026-09-10', w: ['w5', 'w6'], ext: [], artist: 'Ivy Moon', studio: 'Studio Nord', city: 'Oslo', country: 'Norway', status: 'Needs follow-up', notes: 'Verse 2 unfinished. Artist team waiting on new demo.', songs: ['g4'] },
    { id: 's5', date: '2026-09-17', w: ['w1', 'w6'], ext: [], artist: 'Artist X', studio: 'Room 5', city: 'Oslo', country: 'Norway', status: 'Completed', notes: 'Strong idea. Hook needs lift.', songs: ['g5'], start: '13:00', end: '19:00' },
    { id: 's6', date: '2026-09-24', w: ['w3', 'w2'], ext: [], artist: '', studio: 'Grieghallen', city: 'Bergen', country: 'Norway', status: 'Completed', notes: 'Writing camp day 1.', songs: ['g6'] },
    { id: 's16', date: '2026-09-29', w: ['w2', 'w5'], ext: [], artist: 'Mira Sol', studio: 'Studio Nord', city: 'Oslo', country: 'Norway', status: 'Needs follow-up', notes: 'Two ideas started, none finished.', songs: [] },
    { id: 's7', date: '2026-10-01', w: ['w1', 'w2'], ext: [], artist: 'Artist X', studio: 'Room 5', city: 'Oslo', country: 'Norway', status: 'Confirmed', notes: '', songs: [], start: '12:00', end: '18:00' },
    { id: 's8', date: '2026-10-02', w: ['w4'], ext: [], artist: 'Kestrel', studio: 'Atlantis', city: 'Stockholm', country: 'Sweden', status: 'Hold', notes: 'Date on hold. Waiting for artist management to confirm.', songs: [], start: '11:00' },
    { id: 's17', date: '2026-10-03', w: ['w3'], ext: [], artist: 'Nordlys', studio: 'Grieghallen', city: 'Bergen', country: 'Norway', status: 'Confirmed', notes: '', songs: [], start: '13:00', end: '19:00' },
    { id: 's9', date: '2026-10-06', w: ['w5', 'w3'], ext: [], artist: 'Mira Sol', studio: 'Studio Nord', city: 'Oslo', country: 'Norway', status: 'Confirmed', notes: '', songs: [], start: '12:00', end: '17:00' },
    { id: 's10', date: '2026-10-08', w: ['w6', 'w2'], ext: [], artist: 'Ivy Moon', studio: 'Room 5', city: 'Oslo', country: 'Norway', status: 'Confirmed', notes: '', songs: [], start: '14:00', end: '20:00' },
    { id: 's11', date: '2026-10-15', w: ['w1', 'w4'], ext: [], artist: 'Nordlys', studio: 'Sweet Silence', city: 'Copenhagen', country: 'Denmark', status: 'Hold', notes: '', songs: [], start: '10:00', end: '16:00' },
    { id: 's12', date: '2026-11-14', w: ['w1'], ext: ['Liam Carter'], artist: 'Artist X', studio: 'TBC', city: 'London', country: 'UK', status: 'Needs booking', notes: 'Travel grant needed. Studio not booked yet.', songs: [] },
  ],
  G: [
    {
      id: 'g1', title: 'Glass Hearts', artist: 'Mira Sol', session: 's1', date: '2026-08-12', status: 'Cut', cutDate: '2026-09-22', release: 'Single', releaseDate: '2026-11-06', isrc: 'Pending', iswc: 'Pending',
      pub: [{ p: 'w1', share: 40, pub: PUB }, { p: 'w2', share: 40, pub: PUB }, { p: 'Mira Sol', share: 20, pub: 'External' }],
      master: [{ p: 'w1', role: 'Producer royalty', val: '4 pts' }, { p: 'Label (TBC)', role: 'Master owner', val: '100%' }, { p: 'w1', role: 'Producer fee', val: 'Agreed' }],
      versions: [{ n: 'Demo v1', d: '2026-08-13', len: '3:24' }, { n: 'Demo v2', d: '2026-08-28', len: '3:11' }, { n: 'Master', d: '2026-09-20', len: '3:09' }],
      comments: [{ by: 'Manager', d: '2026-09-22', t: 'Cut confirmed! Release date is set.' }],
    },
    {
      id: 'g2', title: 'Northbound', artist: 'Kestrel', session: 's2', date: '2026-08-20', status: 'Pitched', awaitingFeedback: true, isrc: '—', iswc: '—',
      pub: [{ p: 'w4', share: 50, pub: PUB }, { p: 'w3', share: 50, pub: PUB }],
      master: [{ p: 'w3', role: 'Producer royalty', val: 'TBC' }],
      versions: [{ n: 'Demo v1', d: '2026-08-22', len: '2:58' }],
      comments: [{ by: 'Manager', d: '2026-09-05', t: 'Sent to Kestrel A&R. Following up next week.' }],
    },
    {
      id: 'g3', title: 'Slow Burn', artist: 'Nordlys', session: 's3', date: '2026-09-03', status: 'Hold', awaitingFeedback: true, isrc: '—', iswc: '—',
      pub: [{ p: 'w1', share: 50, pub: PUB }, { p: 'Freja Dahl', share: 50, pub: 'External' }],
      master: [{ p: 'w1', role: 'Producer royalty', val: '3 pts' }],
      versions: [{ n: 'Demo v1', d: '2026-09-05', len: '3:40' }],
      comments: [{ by: 'Manager', d: '2026-09-12', t: 'On hold for Nordlys. Label wants a new mix before deciding.' }],
    },
    {
      id: 'g4', title: 'Paper Moon', artist: 'Ivy Moon', session: 's4', date: '2026-09-10', status: 'Demo', awaitingVersion: true, isrc: '—', iswc: '—',
      pub: [{ p: 'w5', share: 50, pub: PUB }, { p: 'w6', share: 50, pub: PUB }],
      master: [{ p: 'w5', role: 'Producer royalty', val: 'TBC' }],
      versions: [{ n: 'Rough idea', d: '2026-09-10', len: '1:52' }],
      comments: [{ by: 'Manager', d: '2026-09-14', t: 'Needs verse 2 before we can pitch it.' }],
    },
    {
      id: 'g5', title: 'Placeholder', artist: 'Artist X', session: 's5', date: '2026-09-17', status: 'Demo', awaitingFeedback: true, awaitingVersion: true, isrc: '—', iswc: '—',
      pub: [{ p: 'w1', share: 40, pub: PUB }, { p: 'w6', share: 35, pub: PUB }, { p: 'Artist X', share: 25, pub: 'External' }],
      master: [{ p: 'w1', role: 'Producer royalty', val: 'TBC' }],
      versions: [{ n: 'Demo v1', d: '2026-09-18', len: '3:02' }, { n: 'Demo v2', d: '2026-09-25', len: '3:05' }],
      comments: [
        { by: 'Manager', d: '2026-09-26', t: 'Verses are great. The hook needs more lift. Try a new one.' },
        { by: 'Brage Solberg', d: '2026-09-27', t: 'On it, will send v3 this week.' },
      ],
    },
    {
      id: 'g6', title: 'Ferris Wheel', artist: '', session: 's6', date: '2026-09-24', status: 'Idea', isrc: '—', iswc: '—',
      pub: [{ p: 'w3', share: 50, pub: PUB }, { p: 'w2', share: 50, pub: PUB }],
      master: [],
      versions: [{ n: 'Voice memo', d: '2026-09-24', len: '0:48' }],
      comments: [],
    },
    {
      id: 'g7', title: 'Afterglow', artist: 'Mira Sol', session: 's13', date: '2026-07-08', status: 'Released', cutDate: '2026-07-30', release: 'Released', releaseDate: '2026-09-12', isrc: 'NO-XXX-26-00041', iswc: 'T-000.000.000-0',
      pub: [{ p: 'w2', share: 50, pub: PUB }, { p: 'w6', share: 50, pub: PUB }],
      master: [{ p: 'Label (TBC)', role: 'Master owner', val: '100%' }],
      versions: [{ n: 'Master', d: '2026-08-01', len: '2:51' }],
      comments: [],
    },
    {
      id: 'g8', title: 'Undertow', artist: 'Kestrel', session: 's14', date: '2026-06-18', status: 'Cut', cutDate: '2026-07-02', release: 'Album · date TBC', isrc: 'Pending', iswc: 'Pending',
      pub: [{ p: 'w1', share: 50, pub: PUB }, { p: 'Liam Carter', share: 50, pub: 'External' }],
      master: [{ p: 'w1', role: 'Producer royalty', val: '3 pts' }],
      versions: [{ n: 'Master', d: '2026-07-15', len: '3:33' }],
      comments: [],
    },
  ],
  T: [
    { id: 't1', type: 'internal', title: "Call Artist X's manager", details: 'Ask about the London dates and whether the label covers travel.', who: MANAGER_ID, due: '2026-10-05', prio: 'High', done: false, l: { w: 'w1', a: 'Artist X', s: 's12' } },
    { id: 't2', type: 'internal', title: 'Book studio for London session', who: MANAGER_ID, due: '2026-10-20', prio: 'Medium', done: false, l: { w: 'w1', s: 's12' } },
    { id: 't3', type: 'internal', title: 'Register work with TONO', details: 'Use the final split from the song page. Both writers are with TONO.', who: MANAGER_ID, due: '2026-10-10', prio: 'Medium', done: false, l: { g: 'g1' } },
    { id: 't4', type: 'internal', title: 'Travel grant application', who: MANAGER_ID, due: '2026-10-02', prio: 'High', done: false, l: { w: 'w1', s: 's12' } },
    { id: 't5', type: 'internal', title: 'Follow up pitch with Kestrel A&R', who: MANAGER_ID, due: '2026-09-29', prio: 'High', done: false, l: { g: 'g2', a: 'Kestrel' } },
    { id: 't6', type: 'internal', title: 'Follow up feedback from Nordlys label', who: MANAGER_ID, due: '2026-10-07', prio: 'Medium', done: false, l: { g: 'g3', a: 'Nordlys' } },
    { id: 't7', type: 'internal', title: 'Plan writer meeting', who: MANAGER_ID, due: '2026-10-09', prio: 'Low', done: false, l: { w: 'w2' } },
    { id: 't8', type: 'internal', title: 'Send invoice for writing camp', who: MANAGER_ID, due: '2026-09-28', prio: 'Medium', done: true, l: { s: 's6' } },
    { id: 't9', type: 'internal', title: 'Follow up contract', who: MANAGER_ID, due: '2026-10-12', prio: 'Medium', done: false, l: { w: 'w5' } },
    { id: 't10', type: 'internal', title: 'Confirm Stockholm session', who: MANAGER_ID, due: '2026-09-30', prio: 'High', done: false, l: { w: 'w4', s: 's8', a: 'Kestrel' } },
    { id: 'c1', type: 'creative', title: 'New hook', details: 'Verses are great, the hook needs more lift. Try two or three options.', who: 'w1', due: '2026-10-03', prio: 'High', done: false, l: { g: 'g5', a: 'Artist X' } },
    { id: 'c2', type: 'creative', title: 'Send stems', who: 'w3', due: '2026-10-01', prio: 'Medium', done: false, l: { g: 'g2' } },
    { id: 'c3', type: 'creative', title: 'Write verse 2', details: 'Keep the same rhyme scheme as verse 1. Demo with the rough vocal is fine.', who: 'w6', due: '2026-10-04', prio: 'High', done: false, l: { g: 'g4', s: 's4' } },
    { id: 'c4', type: 'creative', title: 'Finish demo', who: 'w5', due: '2026-10-06', prio: 'Medium', done: false, l: { g: 'g4' } },
    { id: 'c5', type: 'creative', title: 'Confirm splits', who: 'w4', due: '2026-10-02', prio: 'Medium', done: false, l: { g: 'g2' } },
    { id: 'c6', type: 'creative', title: 'New mix', who: 'w1', due: '2026-10-09', prio: 'Medium', done: false, l: { g: 'g3' } },
    { id: 'c7', type: 'creative', title: 'Send voice memo', who: 'w2', due: '2026-09-25', prio: 'Low', done: true, l: { g: 'g6' } },
    { id: 'c8', type: 'creative', title: 'Sort out voice memos from the camp', who: 'w1', by: 'w1', vis: 'private', due: '2026-10-04', prio: 'Low', done: false, l: { s: 's6' } },
    { id: 'c9', type: 'creative', title: 'Bounce stems for Placeholder', who: 'w1', by: 'w1', vis: 'team', due: '2026-10-08', prio: 'Medium', done: false, l: { g: 'g5' } },
  ],
  W: EXAMPLE_WRITERS,
  C: [
    { id: 'p1', name: 'Liam Carter', kind: 'Writer / Producer', country: 'UK', email: '', phone: '', notes: 'Met at Kore Studios. Great with toplines.' },
    { id: 'p2', name: 'Freja Dahl', kind: 'Writer', country: 'Denmark', email: '', phone: '', notes: '' },
    { id: 'p3', name: 'Mira Sol', kind: 'Artist', country: 'Norway', email: '', phone: '', notes: '' },
    { id: 'p4', name: 'Kestrel', kind: 'Artist', country: 'UK', email: '', phone: '', notes: '' },
    { id: 'p5', name: 'Nordlys', kind: 'Artist', country: 'Denmark', email: '', phone: '', notes: '' },
  ],
  P: [],
};

/** Returns a fresh copy of the example data, moved so BASE lines up with today. */
export function makeInitialData(): Data {
  const off = days(BASE, todayIso());
  const sh = (v?: string) => (v && /^\d{4}-\d\d-\d\d$/.test(v) ? addDays(v, off) : v);
  const d: Data = JSON.parse(JSON.stringify(RAW));
  // Example sessions and tasks were made by you, the manager.
  d.S.forEach((s) => (s.by ??= MANAGER_ID));
  d.T.forEach((t) => (t.owner ??= t.by ?? MANAGER_ID));
  d.S.forEach((s) => (s.date = sh(s.date)!));
  d.T.forEach((t) => (t.due = sh(t.due)!));
  d.G.forEach((g) => {
    g.date = sh(g.date)!;
    g.cutDate = sh(g.cutDate);
    g.releaseDate = sh(g.releaseDate);
    g.versions.forEach((v) => (v.d = sh(v.d)!));
    g.comments.forEach((c) => (c.d = sh(c.d)!));
  });
  return d;
}

/* ---------- Lookups ---------- */

/** Colleagues in the workspace by user id (with the backend): what to call them and their email. */
const PEOPLE = new Map<string, { name: string; email: string }>();
export function syncPeople(list: { id: string; name: string; email: string }[]) {
  PEOPLE.clear();
  list.forEach((p) => PEOPLE.set(p.id, { name: p.name, email: p.email }));
}

export const writerById = (id: string) => WRITERS.find((w) => w.id === id);
export const nameOf = (id: string) => {
  if (id === MANAGER_ID) return manager.name || 'Manager';
  const w = writerById(id);
  if (w) return w.name;
  const p = PEOPLE.get(id);
  return p ? p.name || p.email || 'A colleague' : id;
};
/** An email address for reaching someone in the workspace, if there is one. */
export const emailOf = (id: string) => writerById(id)?.email || PEOPLE.get(id)?.email || '';

/** Who made a session or task, as "You" or their name. Things made before this was recorded count as the manager's. */
export const creatorName = (id: string | undefined, accountId: string) => ((id ?? MANAGER_ID) === accountId ? 'You' : nameOf(id ?? MANAGER_ID));
export const firstName = (id: string) => nameOf(id).split(' ')[0];
export const idForName = (name: string) =>
  name === 'Manager' ? MANAGER_ID : WRITERS.find((w) => w.name === name)?.id ?? name;
/**
 * Takes a writer out of the data for good. Splits, master lines and sessions keep them by name,
 * the way someone who isn't on Roster is listed; the tasks assigned to them go with them.
 */
export function deleteWriter(d: Data, id: string) {
  const name = d.W.find((w) => w.id === id)?.name ?? 'Former writer';
  d.W = d.W.filter((w) => w.id !== id);
  for (const g of d.G) {
    g.pub.forEach((p) => p.p === id && (p.p = name));
    g.master.forEach((m) => m.p === id && (m.p = name));
  }
  for (const s of d.S) {
    if (!s.w.includes(id)) continue;
    s.w = s.w.filter((x) => x !== id);
    s.ext = [...s.ext, name];
  }
  d.T = d.T.filter((t) => t.who !== id);
  d.T.forEach((t) => t.l.w === id && delete t.l.w);
}

/** Counts each name, most first; a tie goes alphabetically (Norwegian order, so Æ, Ø and Å come last). */
export function tally(keys: string[]): [string, number][] {
  const o: Record<string, number> = {};
  keys.forEach((k) => k && (o[k] = (o[k] ?? 0) + 1));
  return Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'nb', { sensitivity: 'base' }));
}

/** Colours for split parties who aren't on the roster, so neighbours in the split bar never blend. */
const OUTSIDE_COLORS = ['#8a867e', '#b0793a', '#5b7d99', '#8d6a91', '#5f8a6a', '#a65f5f'];
/** A colour per split line: a writer's own colour, otherwise the next outside colour. */
export function splitColors(lines: { p: string }[]) {
  let n = 0;
  return lines.map((l) => writerById(l.p)?.color ?? OUTSIDE_COLORS[n++ % OUTSIDE_COLORS.length]);
}

/** Contacts by name, ignoring case: how sessions and songs refer to them. */
export const contactNamed = (d: Data, name: string) => {
  const k = name.trim().toLowerCase();
  return k ? d.C.find((x) => x.name.toLowerCase() === k) : undefined;
};

/** Comments by a manager are signed "Manager"; show the manager's name when there is one. */
export const authorName = (by: string) => (by === 'Manager' ? nameOf(MANAGER_ID) : by);

/** Sorts sessions by day, then by start time (sessions without one first). */
export const bySessionTime = (a: Session, b: Session) => a.date.localeCompare(b.date) || (a.start ?? '').localeCompare(b.start ?? '');

/** "14:00–18:00", "14:00", or '' when no time is set. */
export const sessionTime = (s: Session) => (s.start ? (s.end ? `${s.start}–${s.end}` : s.start) : '');

export const sessionTone = (s: SessionStatus) =>
  (({ Confirmed: 'ok', Hold: 'warn', Planned: 'neutral', Completed: 'plain', 'Needs follow-up': 'warn', 'Needs booking': 'bad' }) as const)[s];

export const songTone = (s: SongStatus) =>
  (({ Idea: 'neutral', Demo: 'acc', Pitched: 'warn', Hold: 'hold', Cut: 'ok', Released: 'ok' }) as const)[s];
