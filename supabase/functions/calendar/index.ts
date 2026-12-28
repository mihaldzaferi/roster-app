// Serves a person's Roster calendar as an .ics subscription:
//   https://<project>.supabase.co/functions/v1/calendar/<token>.ics   (?sessions=0 or ?tasks=0 to leave one out)
// Calendar apps fetch it without signing in, so the secret token in the link is the key
// (deployed with --no-verify-jwt). The data comes from calendar_feed(), which applies the
// same who-sees-what rules as the app.
import { type Feed, buildCalendar } from './ics.ts';

/** The web version's address, for the links in events. Set it with `supabase secrets set APP_URL=…`. */
const APP_URL = Deno.env.get('APP_URL') ?? '';

/** The project's secret key: the new-style `default` key, or the legacy service role key. */
function secretKey() {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (keys.default) return keys.default as string;
  } catch {
    // not set on this project: fall back below
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

const reply = (status: number, body: string) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, 'Use GET');
  const url = new URL(req.url);
  const token = url.searchParams.get('token') ?? url.pathname.split('/').pop()?.replace(/\.ics$/, '') ?? '';
  if (!/^[0-9a-f]{40}$/.test(token)) return reply(404, 'No such calendar.');

  const key = secretKey();
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/calendar_feed`, {
    method: 'POST',
    headers: {
      apikey: key,
      // Legacy keys are JWTs and go in Authorization too; new sb_secret_ keys only in apikey.
      ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ feed_token: token }),
  });
  if (!res.ok) {
    console.error('calendar_feed failed', res.status, await res.text());
    return reply(502, 'Roster couldn’t load this calendar right now. Your calendar app will try again.');
  }
  const feed = (await res.json()) as Feed | null;
  if (!feed) return reply(404, 'This calendar link was replaced with a new one, or its account no longer has access.');

  const ics = buildCalendar(feed, {
    appUrl: APP_URL,
    sessions: url.searchParams.get('sessions') !== '0',
    tasks: url.searchParams.get('tasks') !== '0',
  });
  return new Response(req.method === 'HEAD' ? null : ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="roster.ics"',
      'Cache-Control': 'no-cache, max-age=0',
    },
  });
});
