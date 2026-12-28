-- Client feedback, 14 Oct 2026: task details, session times, links to a writer's releases and to
-- audio versions, the manager's own name, and archiving writers. Only adds; nothing is dropped.

alter table public.tasks add column details text not null default '';

alter table public.sessions
  add column start_time text check (start_time ~ '^\d{2}:\d{2}$'),
  add column end_time text check (end_time ~ '^\d{2}:\d{2}$');

-- One link per line.
alter table public.writers
  add column releases text not null default '',
  add column archived boolean not null default false;
grant insert (releases), update (releases) on public.writers to authenticated;

-- A link to where the audio lives (Dropbox, Drive, SoundCloud…), instead of an uploaded file.
alter table public.song_versions add column link text;

-- What the manager is called, instead of "Manager". Each person sets their own.
alter table public.members add column name text;
grant update (name) on public.members to authenticated;

-- ---------------------------------------------------------------- archived writers
-- An archived writer is off the roster: their login no longer opens the workspace, but their
-- songs, splits and sessions keep their name. Restoring them gives the access back.

create or replace function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
      and not exists (select 1 from public.writers w where w.id = m.writer_id and w.archived)
  );
$$;

create or replace function public.my_writer(ws uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.writer_id from public.members m
  where m.workspace_id = ws and m.user_id = (select auth.uid())
    and not exists (select 1 from public.writers w where w.id = m.writer_id and w.archived);
$$;

/* Archives or restores a writer. Only managers may, so the column isn't writable directly. */
create function public.set_writer_archived(writer uuid, archive boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ws uuid;
begin
  select workspace_id into ws from public.writers where id = writer;
  if ws is null or not public.is_manager(ws) then
    raise exception 'Only a manager can archive or restore a writer.';
  end if;
  update public.writers set archived = archive where id = writer;
end;
$$;

revoke execute on function public.set_writer_archived(uuid, boolean) from public, anon;
grant execute on function public.set_writer_archived(uuid, boolean) to authenticated;
