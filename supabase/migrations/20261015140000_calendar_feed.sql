-- Calendar subscriptions: a private link per person and workspace that Apple Calendar, Google
-- Calendar or Outlook can subscribe to. The `calendar` Edge Function turns calendar_feed() into
-- an .ics file; calendar apps fetch it again every so often, so changes in Roster show up there.

create table public.calendar_feeds (
  token text primary key default encode(extensions.gen_random_bytes(20), 'hex'),
  user_id uuid not null references auth.users on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, workspace_id)
);
-- Only reached through the functions below.
alter table public.calendar_feeds enable row level security;
revoke all on public.calendar_feeds from anon, authenticated;

/* The caller's link token for a workspace, made the first time it's asked for. `renew` replaces
   it, so calendars subscribed with the old link stop getting updates. */
create function public.my_calendar_feed(ws uuid, renew boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t text;
begin
  if auth.uid() is null or not public.is_member(ws) then
    raise exception 'You’re not a member of this workspace.';
  end if;
  if renew then
    delete from public.calendar_feeds where user_id = auth.uid() and workspace_id = ws;
  end if;
  insert into public.calendar_feeds (user_id, workspace_id) values (auth.uid(), ws)
    on conflict (user_id, workspace_id) do nothing;
  select token into t from public.calendar_feeds where user_id = auth.uid() and workspace_id = ws;
  return t;
end;
$$;

revoke execute on function public.my_calendar_feed(uuid, boolean) from public, anon;
grant execute on function public.my_calendar_feed(uuid, boolean) to authenticated;

/*
 * What a link shows, by the same rules as the app: managers get every session in the workspace,
 * writers the sessions they're booked on, and everyone the deadlines of their own open tasks
 * (a manager's internal tasks, a writer's creative ones, private included). Null when the link
 * was replaced or its owner has left or been archived. Sessions from the past year on.
 */
create function public.calendar_feed(feed_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  f public.calendar_feeds;
  m public.members;
  manager boolean;
begin
  select * into f from public.calendar_feeds where token = feed_token;
  if not found then
    return null;
  end if;
  select * into m from public.members where workspace_id = f.workspace_id and user_id = f.user_id;
  if not found or exists (select 1 from public.writers where id = m.writer_id and archived) then
    return null;
  end if;
  manager := m.role in ('admin', 'manager');
  return jsonb_build_object(
    'workspace', (select name from public.workspaces where id = f.workspace_id),
    'writers', (
      select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name)), '[]'::jsonb)
      from public.writers w where w.workspace_id = f.workspace_id
    ),
    'sessions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'date', s.date, 'start', s.start_time, 'end', s.end_time, 'writers', s.writer_ids, 'ext', s.ext,
        'artist', s.artist, 'studio', s.studio, 'city', s.city, 'country', s.country, 'status', s.status, 'notes', s.notes
      ) order by s.date), '[]'::jsonb)
      from public.sessions s
      where s.workspace_id = f.workspace_id
        and s.date >= current_date - 365
        and (manager or m.writer_id = any (s.writer_ids))
    ),
    'tasks', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'details', t.details, 'due', t.due, 'prio', t.prio
      ) order by t.due), '[]'::jsonb)
      from public.tasks t
      where t.workspace_id = f.workspace_id
        and not t.done
        and (
          (manager and t.type = 'internal' and t.owner = f.user_id)
          or (not manager and t.type = 'creative' and t.writer_id = m.writer_id)
        )
    )
  );
end;
$$;

-- Only the Edge Function (with the secret key) reads feeds; the token in the link is the access check.
revoke execute on function public.calendar_feed(text) from public, anon, authenticated;
grant execute on function public.calendar_feed(text) to service_role;
