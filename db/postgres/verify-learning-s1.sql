-- Authorized operator verification for the S1 assignment migration. Synthetic identities and every write roll back.
begin;
set local statement_timeout='60s';
create temporary table learning_s1_actors(actor uuid,other_actor uuid) on commit drop;
insert into learning_s1_actors values(gen_random_uuid(),gen_random_uuid());
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
select actor,'learning-s1-'||actor::text||'@example.invalid','{}'::jsonb,'{}'::jsonb,now(),now() from learning_s1_actors
union all select other_actor,'learning-s1-'||other_actor::text||'@example.invalid','{}'::jsonb,'{}'::jsonb,now(),now() from learning_s1_actors;
grant select on learning_s1_actors to authenticated;
set local role authenticated;
do $verification$
<<verify_s1>>
declare actor uuid; other_actor uuid; course_id uuid; project_id uuid; quiz_id uuid; version_id uuid; answer jsonb; n integer; text_body text:=E'  My own first paragraph about  the case.\n\nSecond line here  ';
begin
  select v.actor,v.other_actor into actor,other_actor from learning_s1_actors v;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  -- (a) plan link
  answer:=public.degreesteps_learning_mutate(actor,'course_create',null,null,'{"title":"Synthetic course","planRef":"req-bus-210"}');
  course_id:=(answer->>'id')::uuid;
  if answer->>'plan_ref'<>'req-bus-210' then raise exception 'Plan link was not saved'; end if;
  answer:=public.degreesteps_learning_mutate(actor,'course_update',course_id,1,'{"title":"Renamed"}');
  if answer->>'plan_ref'<>'req-bus-210' then raise exception 'An unrelated course edit cleared the plan link'; end if;
  answer:=public.degreesteps_learning_mutate(actor,'course_update',course_id,2,'{"planRef":null}');
  if answer->'plan_ref'<>'null'::jsonb then raise exception 'The plan link could not be cleared'; end if;
  -- (b) due date and graded tag
  answer:=public.degreesteps_learning_mutate(actor,'project_create',null,null,jsonb_build_object('courseId',course_id,'kind','writing','title','Case analysis','prompt','Analyze one decision','dueAt',1796000000000));
  project_id:=(answer->>'id')::uuid;
  if (answer->>'due_at')::bigint<>1796000000000 or answer->>'graded'<>'true' then raise exception 'Due date or graded default failed'; end if;
  answer:=public.degreesteps_learning_mutate(actor,'project_schedule',project_id,1,'{"dueAt":null,"graded":false}');
  if answer->'due_at'<>'null'::jsonb or answer->>'graded'<>'false' or (answer->>'revision')::int<>2 or answer->>'status'<>'draft' then raise exception 'Schedule update failed'; end if;
  begin perform public.degreesteps_learning_mutate(actor,'project_schedule',project_id,1,'{"graded":true}'); raise exception 'Stale schedule was accepted';
  exception when sqlstate 'PT409' then null; end;
  begin perform public.degreesteps_learning_mutate(actor,'project_schedule',project_id,2,'{"graded":"yes"}'); raise exception 'A non-boolean graded tag was accepted';
  exception when sqlstate 'PT400' then null; end;
  -- (c) new run actions, and nothing else
  answer:=public.degreesteps_learning_mutate(actor,'run_claim',project_id,2,jsonb_build_object('requestId',gen_random_uuid(),'action','understand'));
  if answer->'project'->>'status'<>'working' then raise exception 'Understand run was not claimed'; end if;
  begin perform public.degreesteps_learning_mutate(actor,'project_schedule',project_id,3,'{"graded":true}'); raise exception 'Schedule changed during a run';
  exception when sqlstate 'PT409' then null; end;
  answer:=public.degreesteps_learning_mutate(actor,'run_fail',project_id,3,jsonb_build_object('requestId',(answer->'project'->>'active_run_id')));
  begin
    perform public.degreesteps_learning_mutate(actor,'run_claim',project_id,4,jsonb_build_object('requestId',gen_random_uuid(),'action','humanize')); raise exception 'An unknown run action was accepted';
  exception when check_violation then null; end;
  -- (d) saved versions: computed hash and word count, append-only, written work only, owner-only
  answer:=public.degreesteps_learning_mutate(actor,'version_create',project_id,null,jsonb_build_object('content',text_body,'origin','pasted'));
  version_id:=(answer->>'id')::uuid;
  if answer ? 'content' then raise exception 'Version content was echoed back'; end if;
  if (answer->>'word_count')::int<>10 or answer->>'origin'<>'pasted' or answer->>'content_hash'<>encode(sha256(convert_to(text_body,'UTF8')),'hex') then raise exception 'Version hash or word count is wrong: %',answer; end if;
  insert into public.degreesteps_learning_versions(user_id,project_id,content,word_count,content_hash) values(actor,project_id,'two words',999,repeat('0',64));
  if not exists(select 1 from public.degreesteps_learning_versions where user_id=actor and content='two words' and word_count=2 and content_hash=encode(sha256(convert_to('two words','UTF8')),'hex')) then raise exception 'A direct write forged the hash or word count'; end if;
  begin update public.degreesteps_learning_versions set content='rewritten' where user_id=actor and id=version_id; raise exception 'A saved version was rewritten';
  exception when insufficient_privilege or sqlstate 'PT409' then null; end;
  answer:=public.degreesteps_learning_mutate(actor,'project_create',null,null,jsonb_build_object('courseId',course_id,'kind','quiz','title','Practice quiz','prompt','Chapter 3'));
  quiz_id:=(answer->>'id')::uuid;
  begin perform public.degreesteps_learning_mutate(actor,'version_create',quiz_id,null,'{"content":"x"}'); raise exception 'A version was saved on a quiz';
  exception when sqlstate 'PT400' then null; end;
  begin perform public.degreesteps_learning_mutate(actor,'version_create',project_id,null,'{"content":"x","origin":"generated"}'); raise exception 'An unknown origin was accepted';
  exception when check_violation then null; end;
  perform set_config('request.jwt.claim.sub',other_actor::text,true);
  if exists(select 1 from public.degreesteps_learning_versions where user_id=actor) then raise exception 'Another user can read saved versions'; end if;
  begin perform public.degreesteps_learning_mutate(other_actor,'version_create',project_id,null,'{"content":"forged"}'); raise exception 'Cross-owner version was saved';
  exception when sqlstate 'PT404' then null; end;
  begin insert into public.degreesteps_learning_versions(user_id,project_id,content) values(actor,project_id,'forged'); raise exception 'Cross-owner direct insert was accepted';
  exception when insufficient_privilege or sqlstate 'PT403' then null; end;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  answer:=public.degreesteps_learning_mutate(actor,'version_delete',project_id,null,jsonb_build_object('versionId',version_id));
  begin perform public.degreesteps_learning_mutate(actor,'version_delete',project_id,null,jsonb_build_object('versionId',version_id)); raise exception 'A deleted version was found again';
  exception when sqlstate 'PT404' then null; end;
  -- Per-assignment cap of 200 saved versions.
  for n in 2..200 loop perform public.degreesteps_learning_mutate(actor,'version_create',project_id,null,jsonb_build_object('content','Draft '||n)); end loop;
  begin perform public.degreesteps_learning_mutate(actor,'version_create',project_id,null,'{"content":"Draft 201"}'); raise exception 'The per-assignment version cap was bypassed';
  exception when sqlstate 'PT409' then null; end;
  -- Saved versions count toward the same private byte counter, exactly.
  reset role;
  if (select total_bytes from degreesteps_private.learning_workspace_sizes where user_id=actor) is distinct from
     coalesce((select sum(octet_length((case when c.plan_ref is null then to_jsonb(c)-'plan_ref' else to_jsonb(c) end)::text)) from public.degreesteps_learning_courses c where c.user_id=actor),0)
     +coalesce((select sum(octet_length((to_jsonb(p)-(case when p.export_review is null then array['export_review'] else array[]::text[] end)-(case when p.due_at is null then array['due_at'] else array[]::text[] end)-(case when p.graded then array['graded'] else array[]::text[] end))::text)) from public.degreesteps_learning_projects p where p.user_id=actor),0)
     +coalesce((select sum(octet_length(to_jsonb(r)::text)) from public.degreesteps_learning_runs r where r.user_id=actor),0)
     +coalesce((select sum(octet_length(to_jsonb(lv)::text)) from public.degreesteps_learning_versions lv where lv.user_id=actor),0)
  then raise exception 'Saved versions drifted the private byte counter'; end if;
  set local role authenticated;
  -- Deleting the assignment removes its versions.
  perform public.degreesteps_learning_mutate(actor,'project_delete',project_id,4,'{}');
  if exists(select 1 from public.degreesteps_learning_versions lv where lv.user_id=actor and lv.project_id=verify_s1.project_id) then raise exception 'Versions outlived their assignment'; end if;
  reset role;
  if (select total_bytes from degreesteps_private.learning_workspace_sizes where user_id=actor) is distinct from
     coalesce((select sum(octet_length((case when c.plan_ref is null then to_jsonb(c)-'plan_ref' else to_jsonb(c) end)::text)) from public.degreesteps_learning_courses c where c.user_id=actor),0)
     +coalesce((select sum(octet_length((to_jsonb(p)-(case when p.export_review is null then array['export_review'] else array[]::text[] end)-(case when p.due_at is null then array['due_at'] else array[]::text[] end)-(case when p.graded then array['graded'] else array[]::text[] end))::text)) from public.degreesteps_learning_projects p where p.user_id=actor),0)
     +coalesce((select sum(octet_length(to_jsonb(r)::text)) from public.degreesteps_learning_runs r where r.user_id=actor),0)
  then raise exception 'Deleted versions were not reclaimed'; end if;
  set local role authenticated;
  -- Portal deletion removes everything.
  perform public.degreesteps_portal_delete(actor,'DELETE MY PORTAL DATA');
  if exists(select 1 from public.degreesteps_learning_versions where user_id=actor) or exists(select 1 from public.degreesteps_learning_courses where user_id=actor) then raise exception 'Portal deletion left private work behind'; end if;
end $verification$;
reset role;
do $operator_checks$
begin
  if exists(select 1 from pg_class where oid='public.degreesteps_learning_versions'::regclass and not relrowsecurity) then raise exception 'Saved versions RLS is disabled'; end if;
  if has_table_privilege('anon','public.degreesteps_learning_versions','SELECT') or has_table_privilege('authenticated','public.degreesteps_learning_versions','UPDATE') then raise exception 'Saved version grants are too broad'; end if;
  if not exists(select 1 from pg_trigger where tgname='learning_versions_guard' and tgrelid='public.degreesteps_learning_versions'::regclass) then raise exception 'Saved versions bypass the workspace guard'; end if;
end $operator_checks$;
rollback;
select jsonb_build_object('passed',true,'scope','S1: plan link, due date and graded tag (CAS, run fence), new run actions only, saved versions with computed hash and word count, append-only, written work only, owner-only RLS, cross-owner rejection, 200-version cap, cascade and portal deletion; all synthetic users and writes rolled back') as verification;
