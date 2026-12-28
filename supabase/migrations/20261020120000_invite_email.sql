-- Invite links work only for the person they're for (20 Oct 2026). A writer's link needs the email
-- on their profile and a colleague's the email it was made with; only an account with that email
-- can use it. Anyone else gets an error and the link stays unused for the right person.

-- Trimmed and lower-cased, so "Name@Example.com " and "name@example.com" are the same address.
create function public.same_email(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select btrim(coalesce(a, '')) <> '' and lower(btrim(coalesce(a, ''))) = lower(btrim(coalesce(b, '')));
$$;

-- "name@example.com" becomes "na•••@example.com": enough for the right person to recognise.
create function public.masked_email(address text) returns text
language sql immutable set search_path = '' as $$
  select case
    when btrim(coalesce(address, '')) = '' then ''
    when position('@' in btrim(address)) < 2 then '•••'
    else lower(left(btrim(address), least(2, position('@' in btrim(address)) - 1)) || '•••' || substr(btrim(address), position('@' in btrim(address))))
  end;
$$;

-- No more links without an email: a writer needs one on their profile, a colleague's invite its own.
drop policy "Managers invite writers, admins invite colleagues" on public.invites;
create policy "Managers invite writers, admins invite colleagues" on public.invites
  for all to authenticated
  using (public.is_manager(workspace_id) and (role = 'writer' or public.is_admin(workspace_id)))
  with check (
    public.is_manager(workspace_id)
    and (
      (role = 'writer' and public.writer_in(workspace_id, writer_id)
        and exists (select 1 from public.writers w where w.id = invites.writer_id and btrim(w.email) <> ''))
      or (role <> 'writer' and public.is_admin(workspace_id) and btrim(email) <> '')
    )
  );

/* Joins the workspace that sent the invite, if the signed-in account has the email it's for. */
create or replace function public.claim_invite(invite_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invites;
  wanted text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  select * into inv from public.invites where token = invite_token;
  if not found then
    raise exception 'This invite link has been used or withdrawn. Ask for a new one.';
  end if;
  wanted := case when inv.role = 'writer' then (select w.email from public.writers w where w.id = inv.writer_id) else inv.email end;
  if btrim(coalesce(wanted, '')) = '' then
    raise exception 'This invite has no email on it, so nobody can use it. Ask for a new one.';
  end if;
  -- The app signs a wrong account out and keeps the link, so it knows this case by its hint.
  if not public.same_email((select u.email from auth.users u where u.id = auth.uid()), wanted) then
    raise exception 'This invite is for %. Sign in or create an account with that email.', public.masked_email(wanted)
      using hint = 'wrong_email';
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

/* What an invite link is for, shown on the sign-in screen before anyone has an account. Nothing
   comes back for a link that was used or withdrawn. */
create function public.invite_info(invite_token text)
returns table (workspace text, invitee text, role text, email_hint text)
language sql stable security definer set search_path = '' as $$
  select ws.name, coalesce(w.name, ''), i.role, public.masked_email(case when i.role = 'writer' then w.email else i.email end)
  from public.invites i
  join public.workspaces ws on ws.id = i.workspace_id
  left join public.writers w on w.id = i.writer_id
  where i.token = invite_token;
$$;
revoke execute on function public.invite_info(text) from public;
grant execute on function public.invite_info(text) to anon, authenticated;
