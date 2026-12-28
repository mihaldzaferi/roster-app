/*
 * Builds the .ics calendar (RFC 5545) for a subscription link from calendar_feed()'s data.
 * No Deno or Node APIs here, so it can be tested on its own.
 *
 * Times are "floating" (no time zone): a session at 14:00 shows at 14:00 wherever the
 * calendar is, which is how Roster stores them.
 */

export type FeedSession = {
  id: string;
  date: string;
  start: string | null;
  end: string | null;
  writers: string[];
  ext: string[];
  artist: string;
  studio: string;
  /** Missing in feeds from before studios had addresses. */
  address?: string;
  city: string;
  country: string;
  status: string;
  notes: string;
};
export type FeedTask = { id: string; title: string; details: string; due: string; prio: string };
export type Feed = { workspace: string; writers: { id: string; name: string }[]; sessions: FeedSession[]; tasks: FeedTask[] };

/** Escapes a TEXT value: backslash, semicolon, comma and line breaks. */
const text = (v: string) => v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines longer than 75 bytes continue on the next line after a space, without splitting a character. */
function fold(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const day = (iso: string) => iso.replaceAll('-', '');
const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
/** "20261017T140000" for a day and "14:00", optionally moved by some minutes (across midnight too). */
function at(iso: string, hm: string, plusMinutes = 0) {
  const [h, m] = hm.split(':').map(Number);
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMinutes(h * 60 + m + plusMinutes);
  return d.toISOString().slice(0, 19).replace(/[-:]/g, '');
}
const stamp = (now: Date) => now.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';

export function buildCalendar(feed: Feed, opts: { appUrl: string; sessions: boolean; tasks: boolean; now?: Date }): string {
  const now = stamp(opts.now ?? new Date());
  const nameOf = new Map(feed.writers.map((w) => [w.id, w.name]));
  const first = (id: string) => (nameOf.get(id) ?? '').split(' ')[0];
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Roster//Calendar subscription//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${text(`Roster · ${feed.workspace}`)}`,
    `X-WR-CALDESC:${text('Sessions and task deadlines from Roster')}`,
    // Ask calendar apps to check for changes every 15 minutes (each app decides in the end).
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
    'X-APPLE-CALENDAR-COLOR:#4B3FD1',
  ];

  if (opts.sessions) {
    for (const s of feed.sessions) {
      const url = `${opts.appUrl}/session/${s.id}`;
      const people = s.writers.map(first).filter(Boolean).concat(s.ext).join(', ');
      lines.push(
        'BEGIN:VEVENT',
        `UID:session-${s.id}@roster`,
        `DTSTAMP:${now}`,
        ...(s.start
          ? [`DTSTART:${at(s.date, s.start)}`, `DTEND:${s.end ? at(s.date, s.end) : at(s.date, s.start, 60)}`]
          : [`DTSTART;VALUE=DATE:${day(s.date)}`, `DTEND;VALUE=DATE:${day(nextDay(s.date))}`]),
        `SUMMARY:${text(`${s.artist ? `${s.artist} session` : 'Writing session'}${s.status === 'Hold' ? ' (Hold)' : ''}`)}`,
        `LOCATION:${text([s.studio === 'TBC' ? '' : s.studio, s.address, s.city, s.country].filter((x) => x && x !== '—').join(', '))}`,
        `DESCRIPTION:${text([`Status: ${s.status}`, people && `With: ${people}`, s.notes, `Open in Roster: ${url}`].filter(Boolean).join('\n'))}`,
        `URL:${url}`,
        ...(s.status === 'Confirmed' ? ['STATUS:CONFIRMED'] : s.status === 'Hold' ? ['STATUS:TENTATIVE'] : []),
        'END:VEVENT',
      );
    }
  }

  if (opts.tasks) {
    for (const t of feed.tasks) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:task-${t.id}@roster`,
        `DTSTAMP:${now}`,
        `DTSTART;VALUE=DATE:${day(t.due)}`,
        `DTEND;VALUE=DATE:${day(nextDay(t.due))}`,
        `SUMMARY:${text(`Due: ${t.title}`)}`,
        `DESCRIPTION:${text([t.details, `Priority: ${t.prio}`, `Open in Roster: ${opts.appUrl}/tasks`].filter(Boolean).join('\n'))}`,
        `URL:${opts.appUrl}/tasks`,
        // A deadline doesn't make you busy that day.
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
