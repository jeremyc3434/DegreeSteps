-- Verify the saved-items migration as an authorized Postgres operator. All fixtures roll back.
begin;
set local statement_timeout='20s';
create temporary table saved_item_test_actors(actor uuid,other_actor uuid) on commit drop;
insert into saved_item_test_actors values(gen_random_uuid(),gen_random_uuid());
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
select id,'saved-item-check-'||id::text||'@example.invalid','{}'::jsonb,'{}'::jsonb,now(),now()
from (select actor as id from saved_item_test_actors union all select other_actor from saved_item_test_actors) test_users;
grant select on saved_item_test_actors to authenticated;

do $verification$
begin
  if has_table_privilege('anon','public.degreesteps_saved_items','SELECT')
    or has_function_privilege('anon','public.degreesteps_saved_items_list(uuid)','EXECUTE')
    or has_function_privilege('anon','public.degreesteps_saved_item_save(uuid,text,text,text,integer)','EXECUTE')
    or has_function_privilege('anon','public.degreesteps_saved_item_delete(uuid,text,integer)','EXECUTE') then
    raise exception 'Anonymous sessions must not have saved item access';
  end if;
end $verification$;

set local role authenticated;
do $verification$
declare owner_id uuid; other_id uuid; item jsonb;
  guide text := '/high-school/homeschool-dual-enrollment/application-checklist/?state=OH&term=fall-2027#ohio';
  first_note text := E'Check the transcript.\nThen email admissions.';
begin
  select actor,other_actor into owner_id,other_id from saved_item_test_actors;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  item := public.degreesteps_saved_item_save(owner_id,guide,'Ohio checklist',first_note)->'item';
  if (item->>'revision')::integer<>1 or item->>'note'<>first_note or item->>'href'<>guide then
    raise exception 'Expected exact guide context and private note to round trip';
  end if;
  if (public.degreesteps_saved_item_save(owner_id,guide,'Duplicate','Other text')->'item') is distinct from item then
    raise exception 'Duplicate save altered the original note';
  end if;
  item := public.degreesteps_saved_item_save(owner_id,guide,'Ohio checklist','New note',1)->'item';
  if (item->>'revision')::integer<>2 or item->>'note'<>'New note' then raise exception 'Note revision did not advance'; end if;
  begin
    perform public.degreesteps_saved_item_save(owner_id,guide,'Ohio checklist','Old note',1);
    raise exception 'Stale update was accepted';
  exception when sqlstate 'PT409' then null; end;
  begin
    perform public.degreesteps_saved_item_delete(owner_id,guide,1);
    raise exception 'Stale deletion was accepted';
  exception when sqlstate 'PT409' then null; end;
  begin
    perform public.degreesteps_saved_item_save(owner_id,'//example.invalid/#ohio','External link','');
    raise exception 'An external link was accepted';
  exception when check_violation then null; end;

  perform set_config('request.jwt.claim.sub',other_id::text,true);
  if jsonb_array_length(public.degreesteps_saved_items_list(other_id)->'items')<>0
    or exists(select 1 from public.degreesteps_saved_items where user_id=owner_id) then
    raise exception 'Saved item was exposed to another account';
  end if;
  begin
    perform public.degreesteps_saved_items_list(owner_id);
    raise exception 'Forged actor was accepted';
  exception when sqlstate 'PT403' then null; end;
  begin
    perform public.degreesteps_saved_item_delete(other_id,guide,2);
    raise exception 'Another account removed the original saved item';
  exception when sqlstate 'PT404' then null; end;
  perform public.degreesteps_saved_item_save(other_id,guide,'Same checklist','Independent note');

  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  if (public.degreesteps_saved_items_list(owner_id)->'items'->0) is distinct from item then
    raise exception 'Other account changed the original saved item';
  end if;
  perform public.degreesteps_portal_delete(owner_id,'DELETE MY PORTAL DATA');
  if jsonb_array_length(public.degreesteps_saved_items_list(owner_id)->'items')<>0 then
    raise exception 'Private saved item survived portal deletion';
  end if;
  perform set_config('request.jwt.claim.sub',other_id::text,true);
  if public.degreesteps_saved_items_list(other_id)->'items'->0->>'note'<>'Independent note' then
    raise exception 'Deletion affected another account';
  end if;
  perform public.degreesteps_saved_item_delete(other_id,guide,1);
  if jsonb_array_length(public.degreesteps_saved_items_list(other_id)->'items')<>0 then
    raise exception 'Saved item was not removed';
  end if;
end $verification$;
reset role;
rollback;
select jsonb_build_object('passed',true,'scope','Saved guide ownership, RLS, exact link, revision, duplicate and deletion checks') as verification;
