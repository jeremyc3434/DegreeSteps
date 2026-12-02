-- Authorized operator verification only. All synthetic users and writes roll back.
-- Execute after the reviewed export-review migration; this file changes no schema.
begin;
set local statement_timeout='30s';
create temporary table learning_export_actors(actor uuid,other_actor uuid) on commit drop;
insert into learning_export_actors values(gen_random_uuid(),gen_random_uuid());
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
select actor,'learning-export-qa-'||actor::text||'@example.invalid','{}'::jsonb,'{}'::jsonb,now(),now() from learning_export_actors
union all select other_actor,'learning-export-qa-'||other_actor::text||'@example.invalid','{}'::jsonb,'{}'::jsonb,now(),now() from learning_export_actors;
grant select on learning_export_actors to authenticated;
set local role authenticated;
do $verification$
<<verify_export>>
declare actor uuid; other_actor uuid; course_id uuid; project_id uuid; ai_run uuid:=gen_random_uuid(); save_run uuid:=gen_random_uuid(); second_save uuid:=gen_random_uuid(); review_run uuid:=gen_random_uuid(); answer jsonb; proposed jsonb; revision_meta jsonb; review_record jsonb; original_content text:='An original synthetic AI draft that has not been revised by the student.'; edited_content text:='A short student revision explaining a different recommendation and reasoning.'; second_content text:='A second student revision with a clearer recommendation and a stronger example.'; original_digest text; current_revision bigint; course_revision bigint; history_before integer; n integer; hourly_limited boolean:=false;
begin
  select v.actor,v.other_actor into actor,other_actor from learning_export_actors v;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  answer:=public.degreesteps_learning_mutate(actor,'course_create',null,null,'{"title":"Synthetic writing course","provider":"Synthetic","syllabus":"Synthetic syllabus"}'); course_id:=(answer->>'id')::uuid; course_revision:=(answer->>'revision')::bigint;
  answer:=public.degreesteps_learning_mutate(actor,'project_create',null,null,jsonb_build_object('courseId',course_id,'kind','writing','title','Synthetic saved paper','prompt','Explain a business recommendation')); project_id:=(answer->>'id')::uuid;
  answer:=public.degreesteps_learning_mutate(actor,'run_claim',project_id,(answer->>'revision')::bigint,jsonb_build_object('requestId',ai_run,'action','draft'));
  answer:=public.degreesteps_learning_mutate(actor,'run_finish',project_id,(answer->'project'->>'revision')::bigint,jsonb_build_object('requestId',ai_run,'artifact',jsonb_build_object('action','draft','content',original_content))); current_revision:=(answer->>'revision')::bigint;
  begin
    perform public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',ai_run,'exportReview','{}'::jsonb)); raise exception 'An unrevised AI draft was approved';
  exception when sqlstate 'PT400' then null; end;
  original_digest:='sha256:'||encode(sha256(convert_to(original_content,'UTF8')),'hex');
  revision_meta:=jsonb_build_object('version',1,'baseRunId',ai_run,'baseContentDigest',original_digest,'contentDigest','sha256:'||encode(sha256(convert_to(edited_content,'UTF8')),'hex'),'editedAt',(extract(epoch from clock_timestamp())*1000)::bigint,'changesSummary',repeat('I revised the reasoning and added my own recommendation. ',2));
  proposed:=jsonb_build_object('action','draft','content',edited_content,'studentRevision',revision_meta,'exportReviewDigest','sha256:'||repeat('a',64),'wordCount',10,'sourceChecks',jsonb_build_object('issues',jsonb_build_array('Unresolved source must remain visible')));
  begin
    perform public.degreesteps_learning_mutate(actor,'student_draft_save',project_id,current_revision,jsonb_build_object('requestId',gen_random_uuid(),'baseRunId',ai_run,'artifact',jsonb_set(jsonb_set(proposed,'{content}',to_jsonb(original_content)),'{studentRevision,contentDigest}',to_jsonb(original_digest)))); raise exception 'An unchanged AI draft was accepted as a student revision';
  exception when sqlstate 'PT400' then null; end;
  select count(*) into history_before from public.degreesteps_learning_runs h where h.user_id=actor and h.project_id=verify_export.project_id;
  perform pg_sleep(0.005);
  answer:=public.degreesteps_learning_mutate(actor,'student_draft_save',project_id,current_revision,jsonb_build_object('requestId',save_run,'baseRunId',ai_run,'artifact',proposed)); current_revision:=(answer->>'revision')::bigint;
  if answer->'artifact' is distinct from proposed or answer->>'last_run_id' is distinct from save_run::text or answer->'export_review' is distinct from 'null'::jsonb then raise exception 'Student prose or visible readiness issues were lost'; end if;
  if (select count(*) from public.degreesteps_learning_runs h where h.user_id=actor and h.project_id=verify_export.project_id)<>history_before+1 then raise exception 'Student draft save did not create exactly one private history record'; end if;
  review_record:=jsonb_build_object('version',1,'artifactDigest',proposed->>'exportReviewDigest','checks',jsonb_build_object('assignment',true,'facts',true,'sources',true,'aiPolicy',true),'reflection',repeat('I checked my reasoning, evidence, sources and assignment requirements. ',2),'reviewedAt',(extract(epoch from clock_timestamp())*1000)::bigint);
  begin
    perform public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',save_run,'exportReview',jsonb_set(review_record,'{checks,sources}','false'))); raise exception 'Unchecked source review was accepted';
  exception when sqlstate 'PT400' then null; end;
  begin
    perform public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',save_run,'exportReview',jsonb_set(review_record,'{artifactDigest}',to_jsonb('sha256:'||repeat('b',64))))); raise exception 'Stale artifact digest was approved';
  exception when sqlstate 'PT409' then null; end;
  answer:=public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',save_run,'exportReview',review_record)); current_revision:=(answer->>'revision')::bigint;
  if answer->'export_review' is distinct from review_record then raise exception 'A valid self-review was not attached to the saved paper'; end if;
  -- A second edit preserves the ORIGINAL AI provenance while using the latest
  -- saved draft as its edit base. No word-count/source issue prevents saving it.
  perform pg_sleep(0.005);
  proposed:=jsonb_set(jsonb_set(proposed,'{content}',to_jsonb(second_content)),'{studentRevision,contentDigest}',to_jsonb('sha256:'||encode(sha256(convert_to(second_content,'UTF8')),'hex')));
  proposed:=jsonb_set(proposed,'{exportReviewDigest}',to_jsonb('sha256:'||repeat('c',64)));
  answer:=public.degreesteps_learning_mutate(actor,'student_draft_save',project_id,current_revision,jsonb_build_object('requestId',second_save,'baseRunId',save_run,'artifact',proposed)); current_revision:=(answer->>'revision')::bigint;
  if answer->'export_review' is distinct from 'null'::jsonb or answer->'artifact'->'studentRevision'->>'baseRunId' is distinct from ai_run::text then raise exception 'A new revision kept stale approval or lost original provenance'; end if;
  begin
    perform public.degreesteps_learning_mutate(actor,'student_draft_save',project_id,current_revision,jsonb_build_object('requestId',gen_random_uuid(),'baseRunId',save_run,'artifact',proposed)); raise exception 'An older edit base overwrote a newer student draft';
  exception when sqlstate 'PT409' then null; end;
  review_record:=jsonb_set(review_record,'{artifactDigest}',to_jsonb(proposed->>'exportReviewDigest'));
  -- Review advice is a separate artifact. Approving export restores the latest
  -- actual paper, while both the advice and paper remain unchanged in history.
  answer:=public.degreesteps_learning_mutate(actor,'run_claim',project_id,current_revision,jsonb_build_object('requestId',review_run,'action','review')); current_revision:=(answer->'project'->>'revision')::bigint;
  answer:=public.degreesteps_learning_mutate(actor,'run_finish',project_id,current_revision,jsonb_build_object('requestId',review_run,'artifact',jsonb_build_object('action','review','content','Synthetic review advice that must not be exported as the paper'))); current_revision:=(answer->>'revision')::bigint;
  begin
    perform public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',save_run,'exportReview',review_record)); raise exception 'An older saved paper was approved';
  exception when sqlstate 'PT409' then null; end;
  select count(*) into history_before from public.degreesteps_learning_runs h where h.user_id=actor and h.project_id=verify_export.project_id;
  answer:=public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',second_save,'exportReview',review_record)); current_revision:=(answer->>'revision')::bigint;
  if answer->'artifact' is distinct from proposed or answer->'export_review' is distinct from review_record or answer->>'last_run_id' is distinct from second_save::text then raise exception 'Export approval failed to restore the latest saved paper'; end if;
  if (select count(*) from public.degreesteps_learning_runs h where h.user_id=actor and h.project_id=verify_export.project_id)<>history_before or not exists(select 1 from public.degreesteps_learning_runs where user_id=actor and id=review_run and artifact->>'action'='review') then raise exception 'Export approval changed private history'; end if;
  begin
    perform public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision-1,jsonb_build_object('baseRunId',second_save,'exportReview',review_record)); raise exception 'Stale project revision was accepted';
  exception when sqlstate 'PT409' then null; end;
  perform set_config('request.jwt.claim.sub',other_actor::text,true);
  if exists(select 1 from public.degreesteps_learning_projects where user_id=actor) then raise exception 'Another actor could read the reviewed paper'; end if;
  begin
    perform public.degreesteps_learning_mutate(other_actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',second_save,'exportReview',review_record)); raise exception 'Another actor approved a private paper';
  exception when sqlstate 'PT404' then null; end;
  begin
    perform public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',second_save,'exportReview',review_record)); raise exception 'Forged actor was accepted';
  exception when sqlstate 'PT403' then null; end;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  -- Direct REST-equivalent project changes invalidate approval too.
  update public.degreesteps_learning_projects set prompt='A changed assignment prompt',revision=revision+1 where user_id=actor and id=verify_export.project_id returning revision into current_revision;
  if exists(select 1 from public.degreesteps_learning_projects where user_id=actor and id=verify_export.project_id and export_review is not null) then raise exception 'Direct project changes retained stale approval'; end if;
  -- Reattach the same saved paper only for the invalidation test, then change
  -- course context through a direct owner write. This is a self-attestation,
  -- never academic certification or financial authorization.
  answer:=public.degreesteps_learning_mutate(actor,'export_review_save',project_id,current_revision,jsonb_build_object('baseRunId',second_save,'exportReview',review_record)); current_revision:=(answer->>'revision')::bigint;
  update public.degreesteps_learning_courses set syllabus='Changed synthetic syllabus',revision=revision+1 where user_id=actor and id=verify_export.course_id;
  if exists(select 1 from public.degreesteps_learning_projects where user_id=actor and id=verify_export.project_id and (export_review is not null or status<>'draft')) then raise exception 'Direct course changes retained a stale review'; end if;
  -- The existing per-owner 500-write hourly cap remains authoritative. Deletes
  -- are still available afterwards; all test data is rolled back regardless.
  for n in 1..510 loop
    begin
      update public.degreesteps_learning_courses set revision=revision+1 where user_id=actor and id=verify_export.course_id;
    exception when sqlstate 'PT429' then hourly_limited:=true; exit; end;
  end loop;
  if not hourly_limited then raise exception 'The 500-write hourly guard was bypassed'; end if;
end $verification$;
reset role;
do $operator_checks$
declare actor uuid; actual_bytes bigint; tracked_bytes bigint;
begin
  select v.actor into actor from learning_export_actors v;
  -- Columns at their defaults (no review, no due date, graded, no plan link) are not counted, matching legacy rows.
  select coalesce((select sum(octet_length((case when c.plan_ref is null then to_jsonb(c)-'plan_ref' else to_jsonb(c) end)::text)) from public.degreesteps_learning_courses c where c.user_id=actor),0)+coalesce((select sum(octet_length((to_jsonb(p)-(case when p.export_review is null then array['export_review'] else array[]::text[] end)-(case when p.due_at is null then array['due_at'] else array[]::text[] end)-(case when p.graded then array['graded'] else array[]::text[] end))::text)) from public.degreesteps_learning_projects p where p.user_id=actor),0)+coalesce((select sum(octet_length(to_jsonb(r)::text)) from public.degreesteps_learning_runs r where r.user_id=actor),0)+coalesce((select sum(octet_length(to_jsonb(v)::text)) from public.degreesteps_learning_versions v where v.user_id=actor),0) into actual_bytes;
  select total_bytes into tracked_bytes from degreesteps_private.learning_workspace_sizes where user_id=actor;
  if actual_bytes is distinct from tracked_bytes or tracked_bytes>26214400 then raise exception 'The aggregate private workspace counter drifted'; end if;
  if (select prosecdef from pg_proc where oid='public.degreesteps_learning_mutate(uuid,text,uuid,bigint,jsonb)'::regprocedure) then raise exception 'Normal workspace RPC bypasses RLS'; end if;
  if has_function_privilege('anon','public.degreesteps_learning_mutate(uuid,text,uuid,bigint,jsonb)','EXECUTE') or not has_function_privilege('authenticated','public.degreesteps_learning_mutate(uuid,text,uuid,bigint,jsonb)','EXECUTE') then raise exception 'Workspace RPC grants changed'; end if;
  if exists(select 1 from pg_class where oid in('public.degreesteps_learning_courses'::regclass,'public.degreesteps_learning_projects'::regclass,'public.degreesteps_learning_runs'::regclass,'public.degreesteps_learning_versions'::regclass) and not relrowsecurity) then raise exception 'Private learning RLS was disabled'; end if;
end $operator_checks$;
rollback;
select jsonb_build_object('passed',true,'scope','Actual Postgres student revision/history, preserved provenance, source-issue preservation, digest/check/reflection review, latest paper restoration after AI advice, stale/CAS rejection, owner/RLS, direct-write invalidation, 500-write cap, exact private byte counter and unchanged RPC grants; all synthetic users and writes rolled back') as verification;
