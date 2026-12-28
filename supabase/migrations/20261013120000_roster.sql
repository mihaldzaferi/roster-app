-- Roster: workspaces, the writers on a roster, sessions, songs with their splits, and tasks.
--
-- Every row belongs to a workspace. Admins and managers see their whole workspace; a writer
-- sees the sessions they're booked on, the songs they're credited on and the tasks meant for
-- them. Writers' private tasks are theirs alone. Row-level security enforces all of this, so
-- the app only ever receives what the signed-in person may see.

-- ---------------------------------------------------------------- tables

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- The roster. A writer may or may not have a login yet (user_id).
create table public.writers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid references auth.users on delete set null,
  name text not null,
  role text not null default '',
  city text not null default '',
  pro text not null default '',
  ipi text not null default '',
  email text not null default '',
  phone text not null default '',
  bio text not null default '',
  color text not null default '#4b3fd1',
  photo_url text,
  created_at timestamptz not null default now()
);
create index writers_workspace on public.writers (workspace_id);
create unique index writers_one_login on public.writers (workspace_id, user_id) where user_id is not null;

-- Who can sign in to a workspace, and as what. A writer member is tied to their roster entry.
create table public.members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('admin', 'manager', 'writer')),
  writer_id uuid references public.writers on delete cascade,
  photo_url text,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id),
  check ((role = 'writer') = (writer_id is not null))
);
create index members_user on public.members (user_id);

-- A link a manager sends a writer so their login joins the workspace as that writer.
create table public.invites (
  token text primary key default encode(extensions.gen_random_bytes(16), 'hex'),
  workspace_id uuid not null references public.workspaces on delete cascade,
  writer_id uuid not null references public.writers on delete cascade,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  date date not null,
  writer_ids uuid[] not null default '{}',
  ext text[] not null default '{}',
  artist text not null default '',
  studio text not null default 'TBC',
  city text not null default '',
  country text not null default '',
  status text not null default 'Hold'
    check (status in ('Planned', 'Confirmed', 'Hold', 'Completed', 'Needs follow-up', 'Needs booking')),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index sessions_workspace on public.sessions (workspace_id);
create index sessions_writers on public.sessions using gin (writer_ids);

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  session_id uuid references public.sessions on delete set null,
  title text not null,
  artist text not null default '',
  date date not null default current_date,
  status text not null default 'Idea' check (status in ('Idea', 'Demo', 'Pitched', 'Hold', 'Cut', 'Released')),
  awaiting_feedback boolean not null default false,
  awaiting_version boolean not null default false,
  cut_date date,
  release text,
  release_date date,
  isrc text not null default '—',
  iswc text not null default '—',
  created_at timestamptz not null default now()
);
create index songs_workspace on public.songs (workspace_id);

-- Publishing shares. A party is a writer on the roster or an outside name.
create table public.song_splits (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  position int not null default 0,
  writer_id uuid references public.writers on delete cascade,
  party text not null default '',
  share numeric not null default 0 check (share >= 0 and share <= 100)
);
create index song_splits_song on public.song_splits (song_id);
create index song_splits_writer on public.song_splits (writer_id);

-- Each party's publishing deal, apart from the shares so a writer sees only their own.
create table public.split_publishers (
  split_id uuid primary key references public.song_splits on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  publisher text not null default ''
);

create table public.song_master (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  position int not null default 0,
  writer_id uuid references public.writers on delete cascade,
  party text not null default '',
  role text not null,
  val text not null default ''
);
create index song_master_song on public.song_master (song_id);

create table public.song_versions (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  position int not null default 0,
  name text not null,
  date date not null default current_date,
  length text not null default '',
  audio_path text
);
create index song_versions_song on public.song_versions (song_id);

create table public.song_comments (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs on delete cascade,
  workspace_id uuid not null references public.workspaces on delete cascade,
  author_user uuid default auth.uid() references auth.users on delete set null,
  -- Set when a writer wrote it; empty means a manager did.
  author_writer uuid references public.writers on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);
create index song_comments_song on public.song_comments (song_id);

-- Internal tasks belong to the manager who made them. Creative tasks belong to a writer;
-- a writer's own task can be private (only them) or shared with the team.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type in ('internal', 'creative')),
  writer_id uuid references public.writers on delete cascade,
  vis text check (vis in ('private', 'team')),
  title text not null,
  due date not null,
  prio text not null default 'Medium' check (prio in ('High', 'Medium', 'Low')),
  done boolean not null default false,
  link_writer uuid references public.writers on delete set null,
  link_artist text,
  link_session uuid references public.sessions on delete set null,
  link_song uuid references public.songs on delete set null,
  created_at timestamptz not null default now(),
  check ((type = 'creative') = (writer_id is not null))
);
create index tasks_workspace on public.tasks (workspace_id);
create index tasks_writer on public.tasks (writer_id);

-- ---------------------------------------------------------------- access helpers
-- Security definer so policies can ask about membership without tripping each other's RLS.

create function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where workspace_id = ws and user_id = (select auth.uid()));
$$;

create function public.is_manager(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where workspace_id = ws and user_id = (select auth.uid()) and role in ('admin', 'manager')
  );
$$;

/* The caller's roster entry in a workspace, if they sign in as a writer there. */
create function public.my_writer(ws uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select writer_id from public.members where workspace_id = ws and user_id = (select auth.uid());
$$;

/* Managers see every song in their workspace; writers the songs they have a share in. */
create function public.can_see_song(song uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.songs s
    where s.id = song
      and (
        public.is_manager(s.workspace_id)
        or exists (
          select 1 from public.song_splits p
          where p.song_id = s.id and p.writer_id = public.my_writer(s.workspace_id)
        )
      )
  );
$$;

create function public.writer_in(ws uuid, writer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.writers where id = writer and workspace_id = ws);
$$;

-- ---------------------------------------------------------------- row-level security

alter table public.workspaces enable row level security;
alter table public.writers enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.sessions enable row level security;
alter table public.songs enable row level security;
alter table public.song_splits enable row level security;
alter table public.split_publishers enable row level security;
alter table public.song_master enable row level security;
alter table public.song_versions enable row level security;
alter table public.song_comments enable row level security;
alter table public.tasks enable row level security;

create policy "Members see their workspace" on public.workspaces
  for select to authenticated using (public.is_member(id));
create policy "Managers rename their workspace" on public.workspaces
  for update to authenticated using (public.is_manager(id)) with check (public.is_manager(id));

create policy "Members see their team" on public.members
  for select to authenticated using (public.is_member(workspace_id));
create policy "People change their own photo" on public.members
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Joining happens through create_workspace() and claim_invite(), never by writing here.
revoke insert, update, delete on public.members from anon, authenticated;
grant update (photo_url) on public.members to authenticated;

create policy "Members see the roster" on public.writers
  for select to authenticated using (public.is_member(workspace_id));
create policy "Managers add writers" on public.writers
  for insert to authenticated with check (public.is_manager(workspace_id));
create policy "Managers and the writer edit a profile" on public.writers
  for update to authenticated
  using (public.is_manager(workspace_id) or id = public.my_writer(workspace_id))
  with check (public.is_manager(workspace_id) or id = public.my_writer(workspace_id));
create policy "Managers remove writers" on public.writers
  for delete to authenticated using (public.is_manager(workspace_id));
-- A roster entry's login is set only by claim_invite().
revoke insert, update on public.writers from anon, authenticated;
grant insert (id, workspace_id, name, role, city, pro, ipi, email, phone, bio, color, photo_url) on public.writers to authenticated;
grant update (name, role, city, pro, ipi, email, phone, bio, color, photo_url) on public.writers to authenticated;

create policy "Managers handle invites" on public.invites
  for all to authenticated
  using (public.is_manager(workspace_id))
  with check (public.is_manager(workspace_id) and public.writer_in(workspace_id, writer_id));

create policy "Managers see all sessions, writers their own" on public.sessions
  for select to authenticated
  using (public.is_manager(workspace_id) or public.my_writer(workspace_id) = any (writer_ids));
create policy "Managers book sessions" on public.sessions
  for insert to authenticated with check (public.is_manager(workspace_id));
create policy "Managers change sessions" on public.sessions
  for update to authenticated using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));
create policy "Managers cancel sessions" on public.sessions
  for delete to authenticated using (public.is_manager(workspace_id));

create policy "Managers see all songs, writers the ones they wrote" on public.songs
  for select to authenticated using (public.can_see_song(id));
create policy "Managers add songs" on public.songs
  for insert to authenticated with check (public.is_manager(workspace_id));
create policy "Managers change songs" on public.songs
  for update to authenticated using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));
create policy "Managers delete songs" on public.songs
  for delete to authenticated using (public.is_manager(workspace_id));

create policy "Everyone on a song sees its shares" on public.song_splits
  for select to authenticated using (public.can_see_song(song_id));
create policy "Managers set shares" on public.song_splits
  for all to authenticated
  using (public.is_manager(workspace_id))
  with check (public.is_manager(workspace_id) and public.can_see_song(song_id));

create policy "Managers see every deal, writers their own" on public.split_publishers
  for select to authenticated
  using (
    public.is_manager(workspace_id)
    or exists (
      select 1 from public.song_splits s
      where s.id = split_id and s.writer_id = public.my_writer(s.workspace_id)
    )
  );
create policy "Managers record deals" on public.split_publishers
  for all to authenticated using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));

create policy "Managers see the master, writers their own lines and the owner" on public.song_master
  for select to authenticated
  using (
    public.is_manager(workspace_id)
    or (public.can_see_song(song_id) and (writer_id = public.my_writer(workspace_id) or role = 'Master owner'))
  );
create policy "Managers set the master" on public.song_master
  for all to authenticated
  using (public.is_manager(workspace_id))
  with check (public.is_manager(workspace_id) and public.can_see_song(song_id));

create policy "Everyone on a song sees its versions" on public.song_versions
  for select to authenticated using (public.can_see_song(song_id));
create policy "Everyone on a song adds versions" on public.song_versions
  for insert to authenticated with check (public.can_see_song(song_id) and public.is_member(workspace_id));
create policy "Managers change versions" on public.song_versions
  for update to authenticated using (public.is_manager(workspace_id)) with check (public.is_manager(workspace_id));
create policy "Managers remove versions" on public.song_versions
  for delete to authenticated using (public.is_manager(workspace_id));

create policy "Everyone on a song reads its comments" on public.song_comments
  for select to authenticated using (public.can_see_song(song_id));
create policy "Everyone on a song comments as themselves" on public.song_comments
  for insert to authenticated
  with check (
    public.can_see_song(song_id)
    and author_user = (select auth.uid())
    and (
      (author_writer is null and public.is_manager(workspace_id))
      or author_writer = public.my_writer(workspace_id)
    )
  );
create policy "Authors edit their comments" on public.song_comments
  for update to authenticated
  using (author_user = (select auth.uid())) with check (author_user = (select auth.uid()));
create policy "Authors delete their comments" on public.song_comments
  for delete to authenticated using (author_user = (select auth.uid()));

-- Managers see writers' tasks except private ones, and their own internal tasks.
-- Writers see the tasks assigned to them, including the ones they made.
create policy "See your tasks" on public.tasks
  for select to authenticated
  using (
    (public.is_manager(workspace_id) and (
      (type = 'creative' and vis is distinct from 'private')
      or (type = 'internal' and owner = (select auth.uid()))
    ))
    or (type = 'creative' and writer_id = public.my_writer(workspace_id))
  );
create policy "Create tasks" on public.tasks
  for insert to authenticated
  with check (
    owner = (select auth.uid())
    and (
      (public.is_manager(workspace_id) and vis is null and (writer_id is null or public.writer_in(workspace_id, writer_id)))
      or (type = 'creative' and writer_id = public.my_writer(workspace_id) and vis in ('private', 'team'))
    )
  );
create policy "Update the tasks you see" on public.tasks
  for update to authenticated
  using (
    (public.is_manager(workspace_id) and (
      (type = 'creative' and vis is distinct from 'private')
      or (type = 'internal' and owner = (select auth.uid()))
    ))
    or (type = 'creative' and writer_id = public.my_writer(workspace_id))
  )
  with check (
    (public.is_manager(workspace_id) and (
      (type = 'creative' and vis is distinct from 'private')
      or (type = 'internal' and owner = (select auth.uid()))
    ))
    or (type = 'creative' and writer_id = public.my_writer(workspace_id))
  );
create policy "Delete your own tasks, or writers' shared tasks as a manager" on public.tasks
  for delete to authenticated
  using (
    owner = (select auth.uid())
    or (public.is_manager(workspace_id) and type = 'creative' and vis is distinct from 'private')
  );

-- ---------------------------------------------------------------- joining

/* Starts an empty workspace with the caller as its admin. */
create function public.create_workspace(ws_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ws uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.workspaces (name) values (coalesce(nullif(trim(ws_name), ''), 'My workspace')) returning id into ws;
  insert into public.members (workspace_id, user_id, role) values (ws, auth.uid(), 'admin');
  return ws;
end;
$$;

/* Joins the workspace that sent the invite, as the writer it was made for. */
create function public.claim_invite(invite_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invites;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  select * into inv from public.invites where token = invite_token;
  if not found then
    raise exception 'This invite link has been used or withdrawn. Ask your manager for a new one.';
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

revoke execute on function public.create_workspace(text) from public, anon;
revoke execute on function public.claim_invite(text) from public, anon;
grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.claim_invite(text) to authenticated;

-- ---------------------------------------------------------------- live updates

alter publication supabase_realtime add table
  public.writers, public.members, public.sessions, public.songs, public.song_splits, public.split_publishers,
  public.song_master, public.song_versions, public.song_comments, public.tasks;

-- ---------------------------------------------------------------- profile photos

insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;

-- Photos live under <workspace id>/; members of that workspace may add and replace them.
create policy "Members read their workspace's photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "Members upload photos to their workspace" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "Members replace photos in their workspace" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and public.is_member(((storage.foldername(name))[1])::uuid));
