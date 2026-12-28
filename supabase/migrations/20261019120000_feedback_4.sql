-- Client feedback, 19 Oct 2026: who booked a session, studios to pick from, a country on writers'
-- profiles, artists and outside collaborators as contacts, and colleagues with their own roles
-- (Admin, Manager, Publisher). Only adds and widens; nothing is dropped.

-- ---------------------------------------------------------------- sessions and writers

-- Who booked a session, so writers know whom to ask. Sessions from before count as the admin's.
alter table public.sessions
  add column created_by uuid default auth.uid() references auth.users on delete set null,
  add column address text not null default '';
update public.sessions s
  set created_by = (
    select m.user_id from public.members m
    where m.workspace_id = s.workspace_id and m.role = 'admin'
    order by m.created_at limit 1
  )
  where created_by is null;

alter table public.writers add column country text not null default '';
grant insert (country), update (country) on public.writers to authenticated;

-- ---------------------------------------------------------------- studios and contacts

-- Studios used before, offered when booking. Writers see them (sessions show where they are).
create table public.studios (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null,
  address text not null default '',
  city text not null default '',
  country text not null default '',
  created_at timestamptz not null default now()
);
create index studios_workspace on public.studios (workspace_id);
alter table public.studios enable row level security;
create policy "Members see the studios" on public.studios
  for select to authenticated using (public.is_member(workspace_id));
create policy "Managers keep the studios" on public.studios
  for all to authenticated using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));

-- Artists, and writers or producers from outside the roster who took part in a session. Sessions
-- and songs name them, so the app matches them by name. The managers' own address book.
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null,
  kind text not null default '',
  country text not null default '',
  email text not null default '',
  phone text not null default '',
  notes text not null default '',
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index contacts_workspace on public.contacts (workspace_id);
alter table public.contacts enable row level security;
create policy "Managers keep the contacts" on public.contacts
  for all to authenticated using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));

alter publication supabase_realtime add table public.studios, public.contacts;

-- ---------------------------------------------------------------- colleagues and roles
-- Publisher joins Admin and Manager, with the same access as a manager. Only admins invite
-- colleagues, change their roles and remove them; managers keep inviting writers.

do $$
declare
  c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.members'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%''admin''%'
  loop
    execute format('alter table public.members drop constraint %I', c);
  end loop;
end;
$$;
alter table public.members add constraint members_role_check check (role in ('admin', 'manager', 'publisher', 'writer'));

create or replace function public.is_manager(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where workspace_id = ws and user_id = (select auth.uid()) and role in ('admin', 'manager', 'publisher')
  );
$$;

create function public.is_admin(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where workspace_id = ws and user_id = (select auth.uid()) and role = 'admin');
$$;

-- An invite is for a writer on the roster, or for a colleague with the role they'll get.
alter table public.invites
  add column role text not null default 'writer' check (role in ('admin', 'manager', 'publisher', 'writer')),
  add column email text not null default '',
  alter column writer_id drop not null;
alter table public.invites add constraint invites_role_writer check ((role = 'writer') = (writer_id is not null));

drop policy "Managers handle invites" on public.invites;
create policy "Managers invite writers, admins invite colleagues" on public.invites
  for all to authenticated
  using (public.is_manager(workspace_id) and (role = 'writer' or public.is_admin(workspace_id)))
  with check (
    public.is_manager(workspace_id)
    and (
      (role = 'writer' and public.writer_in(workspace_id, writer_id))
      or (role <> 'writer' and public.is_admin(workspace_id))
    )
  );

/* Joins the workspace that sent the invite: as the writer it was made for, or as a colleague. */
create or replace function public.claim_invite(invite_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invites;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  select * into inv from public.invites where token = invite_token;
  if not found then
    raise exception 'This invite link has been used or withdrawn. Ask for a new one.';
  end if;
  if inv.role <> 'writer' then
    if exists (select 1 from public.members where workspace_id = inv.workspace_id and user_id = auth.uid()) then
      raise exception 'You’re already a member of this workspace.';
    end if;
    insert into public.members (workspace_id, user_id, role) values (inv.workspace_id, auth.uid(), inv.role);
    delete from public.invites where token = inv.token;
    return inv.workspace_id;
  end if;
  if exists (select 1 from public.writers where id = inv.writer_id and user_id is not null and user_id <> auth.uid()) then
    raise exception 'Someone has already joined with this invite.';
  end if;
  update public.writers set user_id = auth.uid() where id = inv.writer_id;
  insert into public.members (workspace_id, user_id, role, writer_id)
    values (inv.workspace_id, auth.uid(), 'writer', inv.writer_id)
    on conflict (workspace_id, user_id) do nothing;
  delete from public.invites where writer_id = inv.writer_id;
  return inv.workspace_id;
end;
$$;

/* Who has a login in the workspace, with their email. Managers see everyone; writers see the
   staff (to know whom to contact) and themselves. */
create function public.member_directory(ws uuid)
returns table (user_id uuid, email text, name text, role text, writer_id uuid, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.name, m.role, m.writer_id, m.created_at
  from public.members m
  join auth.users u on u.id = m.user_id
  where m.workspace_id = ws
    and public.is_member(ws)
    and (public.is_manager(ws) or m.role <> 'writer' or m.user_id = (select auth.uid()))
  order by m.created_at;
$$;

/* Changes a colleague's role. Admins only, and a workspace always keeps at least one admin. */
create function public.set_member_role(ws uuid, member uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cur text;
begin
  if not public.is_admin(ws) then
    raise exception 'Only an admin can change roles.';
  end if;
  if new_role not in ('admin', 'manager', 'publisher') then
    raise exception 'A colleague is an Admin, a Manager or a Publisher.';
  end if;
  select role into cur from public.members where workspace_id = ws and user_id = member;
  if cur is null or cur = 'writer' then
    raise exception 'That person isn’t a colleague in this workspace.';
  end if;
  if cur = 'admin' and new_role <> 'admin'
    and (select count(*) from public.members where workspace_id = ws and role = 'admin') = 1 then
    raise exception 'The workspace needs at least one admin. Make someone else admin first.';
  end if;
  update public.members set role = new_role where workspace_id = ws and user_id = member;
end;
$$;

/* Takes a colleague's access away. Writers are archived instead, which keeps their work. */
create function public.remove_member(ws uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cur text;
begin
  if not public.is_admin(ws) then
    raise exception 'Only an admin can remove people.';
  end if;
  select role into cur from public.members where workspace_id = ws and user_id = member;
  if cur is null or cur = 'writer' then
    raise exception 'That person isn’t a colleague in this workspace. Archive a writer from their profile.';
  end if;
  if cur = 'admin' and (select count(*) from public.members where workspace_id = ws and role = 'admin') = 1 then
    raise exception 'The workspace needs at least one admin.';
  end if;
  delete from public.members where workspace_id = ws and user_id = member;
end;
$$;

revoke execute on function public.member_directory(uuid) from public, anon;
revoke execute on function public.set_member_role(uuid, uuid, text) from public, anon;
revoke execute on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.member_directory(uuid) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- publishers elsewhere

/* Puts the demo workspace back to the example data. Only its staff can. */
create or replace function public.reset_demo() returns void
language plpgsql security definer set search_path = '' as $$
declare
  ws uuid;
begin
  select m.workspace_id into ws
    from public.members m join public.workspaces w on w.id = m.workspace_id
    where m.user_id = auth.uid() and w.is_demo and m.role in ('admin', 'manager', 'publisher')
    limit 1;
  if ws is null then
    raise exception 'Only a manager of the demo workspace can reset it.';
  end if;
  perform public.seed_demo(ws, auth.uid());
end;
$$;

/* The calendar feed: as before, with publishers counted as managers and the studio's address. */
create or replace function public.calendar_feed(feed_token text) returns jsonb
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
  manager := m.role in ('admin', 'manager', 'publisher');
  return jsonb_build_object(
    'workspace', (select name from public.workspaces where id = f.workspace_id),
    'writers', (
      select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name)), '[]'::jsonb)
      from public.writers w where w.workspace_id = f.workspace_id
    ),
    'sessions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'date', s.date, 'start', s.start_time, 'end', s.end_time, 'writers', s.writer_ids, 'ext', s.ext,
        'artist', s.artist, 'studio', s.studio, 'address', s.address, 'city', s.city, 'country', s.country, 'status', s.status, 'notes', s.notes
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
