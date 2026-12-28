export const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const pd = (s: string) => new Date(s + 'T12:00:00');

export const todayIso = () => isoOf(new Date());

export const days = (a: string, b: string) => Math.round((pd(b).getTime() - pd(a).getTime()) / 864e5);

export const addDays = (iso: string, n: number) => {
  const d = pd(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};

export const fmt = (s: string, o?: Intl.DateTimeFormatOptions) =>
  pd(s).toLocaleDateString('en-GB', o ?? { weekday: 'short', day: 'numeric', month: 'short' });

export const fmtShort = (s: string) => fmt(s, { day: 'numeric', month: 'short' });

export function weekRange(today: string): [string, string] {
  const d = pd(today);
  const monday = addDays(today, -((d.getDay() + 6) % 7));
  return [monday, addDays(monday, 6)];
}

export function greet(now = new Date()) {
  const h = now.getHours();
  if (h < 5) return 'Working late';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Working late';
}

export const dateLine = (today: string) => fmt(today, { weekday: 'long', day: 'numeric', month: 'long' });

const MANAGER_MSG = [
  'It’s the weekend. Here’s what’s coming up next week.',
  'New week. Here’s what’s lined up for the roster.',
  'Here’s your roster and your day.',
  'Halfway through the week. Here’s where things stand.',
  'Here’s your roster and your day.',
  'Last push before the weekend. Close out what you can.',
  'It’s the weekend. Here’s what’s coming up next week.',
];

const WRITER_MSG = [
  'Enjoy the weekend. Here’s what’s coming up.',
  'New week, new songs. Here’s what’s lined up.',
  'Here’s your week and what to do next.',
  'Halfway through the week. Here’s what’s next.',
  'Here’s your week and what to do next.',
  'Wrap up your tasks before the weekend.',
  'Enjoy the weekend. Here’s what’s coming up.',
];

export const dayMsg = (today: string, manager: boolean) =>
  (manager ? MANAGER_MSG : WRITER_MSG)[pd(today).getDay()];

export function dueLabel(due: string, done: boolean, today: string): { text: string; tone: 'late' | 'soon' | 'normal' } {
  const n = days(today, due);
  if (done) return { text: fmtShort(due), tone: 'normal' };
  if (n < 0) return { text: `Overdue · ${fmtShort(due)}`, tone: 'late' };
  if (n === 0) return { text: 'Today', tone: 'soon' };
  if (n === 1) return { text: 'Tomorrow', tone: 'soon' };
  if (n === 2) return { text: fmtShort(due), tone: 'soon' };
  return { text: fmtShort(due), tone: 'normal' };
}

/** "October", or "October 2027" when it isn't this year. */
export const monthLabel = (iso: string, today: string) =>
  fmt(iso, iso.slice(0, 4) === today.slice(0, 4) ? { month: 'long' } : { month: 'long', year: 'numeric' });

/** Splits an already sorted list into consecutive runs that share a label, keeping their order. */
export function groupInOrder<T>(list: T[], label: (x: T) => string): { label: string; items: T[] }[] {
  const out: { label: string; items: T[] }[] = [];
  for (const x of list) {
    const l = label(x);
    const last = out[out.length - 1];
    if (last && last.label === l) last.items.push(x);
    else out.push({ label: l, items: [x] });
  }
  return out;
}
