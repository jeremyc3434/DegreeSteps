-- Private guide bookmarks and notes. Keep the saved link scoped to supported guides.
create table public.degreesteps_saved_items (
  user_id uuid not null references public.degreesteps_profiles(user_id) on delete cascade,
  href text not null check (char_length(href) <= 500 and href ~ '^/(high-school|homeschool)/([a-z0-9-]+/)*([?][A-Za-z0-9_-]+=[A-Za-z0-9_-]+(&[A-Za-z0-9_-]+=[A-Za-z0-9_-]+)*)?#[A-Za-z0-9_-]+$'),
  title text not null check (char_length(title) <= 180 and btrim(title) <> '' and title !~ '[[:cntrl:]]'),
  note text not null default '' check (char_length(note) <= 1500 and translate(note,E'\n\r\t','') !~ '[[:cntrl:]]'),
  revision integer not null default 1 check (revision > 0),
  created_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint) check (created_at >= 0),
  updated_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint) check (updated_at >= 0),
  primary key (user_id,href)
);
create index degreesteps_saved_items_owner on public.degreesteps_saved_items(user_id,updated_at desc,href);
alter table public.degreesteps_saved_items enable row level security;
revoke all on public.degreesteps_saved_items from public,anon,authenticated,service_role;
grant select,delete on public.degreesteps_saved_items to authenticated;
grant insert (user_id,href,title,note),update (title,note,revision) on public.degreesteps_saved_items to authenticated;
create policy degreesteps_saved_items_owner on public.degreesteps_saved_items for all to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

-- Protect the same account bounds for RPCs and direct authenticated table requests.
create function degreesteps_private.guard_portal_saved_item_write() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid := auth.uid(); row_owner uuid; action_name text; hourly_limit integer; bucket bigint;
begin
  if tg_op='DELETE' and pg_catalog.pg_trigger_depth()>1 then return old; end if;
  row_owner := case when tg_op='DELETE' then old.user_id else new.user_id end;
  if actor is null or actor is distinct from row_owner then
    raise sqlstate 'PT403' using message='owner_mismatch';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,817231));
  if tg_op='INSERT' and (select count(*) from public.degreesteps_saved_items where user_id=actor)>=100 then
    raise sqlstate 'PT409' using message='saved_item_limit';
  elsif tg_op='UPDATE' then
    if new.href<>old.href or new.created_at<>old.created_at then
      raise sqlstate 'PT403' using message='saved_item_identity_immutable';
    end if;
    if new.revision<>old.revision+1 then raise sqlstate 'PT409' using message='revision_conflict'; end if;
    new.updated_at := (extract(epoch from clock_timestamp())*1000)::bigint;
  end if;
  action_name := case when tg_op='DELETE' then 'delete' else 'save' end;
  hourly_limit := case action_name when 'save' then 60 else 40 end;
  bucket := floor(extract(epoch from clock_timestamp())/3600)::bigint*3600000;
  insert into degreesteps_private.portal_rate_limits(user_id,action,window_start,count) values(actor,action_name,bucket,1)
  on conflict(user_id,action) do update set count=case when portal_rate_limits.window_start=excluded.window_start then portal_rate_limits.count+1 else 1 end,
  window_start=excluded.window_start where portal_rate_limits.window_start<>excluded.window_start or portal_rate_limits.count<hourly_limit;
  if not found then raise sqlstate 'PT429' using message='write_limit'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function degreesteps_private.guard_portal_saved_item_write() from public,anon,authenticated,service_role;
create trigger degreesteps_saved_item_guard before insert or update or delete on public.degreesteps_saved_items
  for each row execute function degreesteps_private.guard_portal_saved_item_write();

create function public.degreesteps_saved_items_list(p_actor_id uuid) returns jsonb
language plpgsql stable security invoker set search_path=pg_catalog as $$
declare actor uuid := public.degreesteps_assert_actor(p_actor_id); result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('href',href,'title',title,'note',note,'revision',revision,
    'createdAt',created_at,'updatedAt',updated_at) order by updated_at desc,href),'[]'::jsonb)
  into result from public.degreesteps_saved_items where user_id=actor;
  return jsonb_build_object('items',result);
end $$;

create function public.degreesteps_saved_item_save(p_actor_id uuid,p_href text,p_title text,p_note text default null,p_revision integer default null) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare actor uuid := public.degreesteps_assert_actor(p_actor_id); item public.degreesteps_saved_items;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,817231));
  select * into item from public.degreesteps_saved_items where user_id=actor and href=p_href;
  if p_revision is null then
    if not found then
      perform public.degreesteps_profile_get(actor);
      insert into public.degreesteps_saved_items(user_id,href,title,note)
        values(actor,p_href,btrim(p_title),coalesce(p_note,'')) returning * into item;
    end if;
  else
    if not found then raise sqlstate 'PT404' using message='saved_item_not_found'; end if;
    if item.revision<>p_revision then raise sqlstate 'PT409' using message='revision_conflict'; end if;
    update public.degreesteps_saved_items set title=btrim(p_title),note=coalesce(p_note,note),revision=revision+1
      where user_id=actor and href=p_href and revision=p_revision returning * into item;
    if not found then raise sqlstate 'PT409' using message='revision_conflict'; end if;
  end if;
  return jsonb_build_object('item',jsonb_build_object('href',item.href,'title',item.title,'note',item.note,
    'revision',item.revision,'createdAt',item.created_at,'updatedAt',item.updated_at));
end $$;

create function public.degreesteps_saved_item_delete(p_actor_id uuid,p_href text,p_revision integer) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare actor uuid := public.degreesteps_assert_actor(p_actor_id); prior integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,817231));
  select revision into prior from public.degreesteps_saved_items where user_id=actor and href=p_href;
  if not found then raise sqlstate 'PT404' using message='saved_item_not_found'; end if;
  if prior is distinct from p_revision then raise sqlstate 'PT409' using message='revision_conflict'; end if;
  delete from public.degreesteps_saved_items where user_id=actor and href=p_href and revision=p_revision;
  if not found then raise sqlstate 'PT409' using message='revision_conflict'; end if;
  return jsonb_build_object('deleted',true);
end $$;

revoke all on function public.degreesteps_saved_items_list(uuid),public.degreesteps_saved_item_save(uuid,text,text,text,integer),
  public.degreesteps_saved_item_delete(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.degreesteps_saved_items_list(uuid),public.degreesteps_saved_item_save(uuid,text,text,text,integer),
  public.degreesteps_saved_item_delete(uuid,text,integer) to authenticated;
