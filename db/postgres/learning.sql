-- Private course workspace. All normal RPCs retain the caller's RLS identity.
-- Apply only after reviewing verify-learning.sql. No existing portal tables change.
create schema if not exists degreesteps_private;
revoke all on schema degreesteps_private from public, anon, authenticated;

create table public.degreesteps_learning_courses (
  user_id uuid not null references public.degreesteps_profiles(user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  provider text not null default '' check (char_length(provider)<=120),
  syllabus text not null default '' check (char_length(syllabus)<=24000),
  plan_ref text check (plan_ref is null or (char_length(plan_ref) between 1 and 200 and plan_ref !~ '[[:cntrl:]]')),
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  created_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  updated_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  primary key(user_id,id)
);
create index degreesteps_learning_courses_page on public.degreesteps_learning_courses(user_id,updated_at desc,id);

create table public.degreesteps_learning_projects (
  user_id uuid not null references public.degreesteps_profiles(user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  course_id uuid not null,
  kind text not null check (kind in ('writing','study','quiz','flashcards','presentation','discussion')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 12000),
  rubric text not null default '' check (char_length(rubric)<=8000),
  student_notes text not null default '' check (char_length(student_notes)<=12000),
  sources jsonb not null default '[]' check (jsonb_typeof(sources)='array' and jsonb_array_length(sources)<=8 and octet_length(sources::text)<=80000),
  artifact jsonb check (artifact is null or (jsonb_typeof(artifact)='object' and octet_length(artifact::text)<=300000)),
  export_review jsonb check (export_review is null or (jsonb_typeof(export_review)='object' and octet_length(export_review::text)<=16000)),
  status text not null default 'draft' check (status in ('draft','working','ready')),
  due_at bigint check (due_at is null or due_at between 0 and 9007199254740991),
  graded boolean not null default true,
  active_run_id uuid,
  active_until bigint,
  last_run_id uuid,
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  created_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  updated_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  primary key(user_id,id),
  foreign key(user_id,course_id) references public.degreesteps_learning_courses(user_id,id) on delete cascade,
  check ((active_run_id is null and active_until is null and status<>'working') or (active_run_id is not null and active_until is not null and status='working'))
);
create index degreesteps_learning_projects_page on public.degreesteps_learning_projects(user_id,course_id,updated_at desc,id);

create table public.degreesteps_learning_runs (
  user_id uuid not null references public.degreesteps_profiles(user_id) on delete cascade,
  id uuid not null,
  project_id uuid not null,
  action text not null check (action in ('plan','draft','review','study','quiz','flashcards','presentation','discussion','understand','outline','check','hint','answer_check')),
  message text not null default '' check (char_length(message)<=4000),
  status text not null check (status in ('working','completed','failed')),
  artifact jsonb check (artifact is null or (jsonb_typeof(artifact)='object' and octet_length(artifact::text)<=300000)),
  error_code text check (error_code is null or error_code ~ '^[a-z_]{1,60}$'),
  created_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  updated_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  primary key(user_id,id),
  foreign key(user_id,project_id) references public.degreesteps_learning_projects(user_id,id) on delete cascade
);
create index degreesteps_learning_runs_project on public.degreesteps_learning_runs(user_id,project_id,created_at desc);

create table public.degreesteps_learning_versions (
  user_id uuid not null references public.degreesteps_profiles(user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  project_id uuid not null,
  content text not null check (char_length(content)<=120000),
  word_count integer not null default 0 check (word_count between 0 and 120000),
  content_hash text not null default '' check (content_hash ~ '^([a-f0-9]{64})?$'),
  origin text not null default 'typed' check (origin in ('typed','pasted','uploaded')),
  created_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  updated_at bigint not null default ((extract(epoch from clock_timestamp())*1000)::bigint),
  primary key(user_id,id),
  foreign key(user_id,project_id) references public.degreesteps_learning_projects(user_id,id) on delete cascade
);
create index degreesteps_learning_versions_project on public.degreesteps_learning_versions(user_id,project_id,created_at desc);

create table degreesteps_private.learning_write_limits (
  user_id uuid primary key references public.degreesteps_profiles(user_id) on delete cascade,
  hour_bucket bigint not null,
  count integer not null check (count between 1 and 500)
);
alter table degreesteps_private.learning_write_limits enable row level security;
revoke all on degreesteps_private.learning_write_limits from public,anon,authenticated;
create table degreesteps_private.learning_workspace_sizes (
  user_id uuid primary key references public.degreesteps_profiles(user_id) on delete cascade,
  total_bytes bigint not null default 0 check (total_bytes between 0 and 26214400)
);
alter table degreesteps_private.learning_workspace_sizes enable row level security;
revoke all on degreesteps_private.learning_workspace_sizes from public,anon,authenticated;

alter table public.degreesteps_learning_courses enable row level security;
alter table public.degreesteps_learning_projects enable row level security;
alter table public.degreesteps_learning_runs enable row level security;
revoke all on public.degreesteps_learning_courses,public.degreesteps_learning_projects,public.degreesteps_learning_runs from public,anon;
grant select,insert,update,delete on public.degreesteps_learning_courses,public.degreesteps_learning_projects,public.degreesteps_learning_runs to authenticated;
create policy learning_courses_owner_select on public.degreesteps_learning_courses for select to authenticated using ((select auth.uid())=user_id);
create policy learning_courses_owner_insert on public.degreesteps_learning_courses for insert to authenticated with check ((select auth.uid())=user_id);
create policy learning_courses_owner_update on public.degreesteps_learning_courses for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy learning_courses_owner_delete on public.degreesteps_learning_courses for delete to authenticated using ((select auth.uid())=user_id);
create policy learning_projects_owner_select on public.degreesteps_learning_projects for select to authenticated using ((select auth.uid())=user_id);
create policy learning_projects_owner_insert on public.degreesteps_learning_projects for insert to authenticated with check ((select auth.uid())=user_id);
create policy learning_projects_owner_update on public.degreesteps_learning_projects for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy learning_projects_owner_delete on public.degreesteps_learning_projects for delete to authenticated using ((select auth.uid())=user_id);
create policy learning_runs_owner_select on public.degreesteps_learning_runs for select to authenticated using ((select auth.uid())=user_id);
create policy learning_runs_owner_insert on public.degreesteps_learning_runs for insert to authenticated with check ((select auth.uid())=user_id);
create policy learning_runs_owner_update on public.degreesteps_learning_runs for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy learning_runs_owner_delete on public.degreesteps_learning_runs for delete to authenticated using ((select auth.uid())=user_id);
alter table public.degreesteps_learning_versions enable row level security;
revoke all on public.degreesteps_learning_versions from public,anon,authenticated;
grant select,insert,delete on public.degreesteps_learning_versions to authenticated;
create policy learning_versions_owner_select on public.degreesteps_learning_versions for select to authenticated using ((select auth.uid())=user_id);
create policy learning_versions_owner_insert on public.degreesteps_learning_versions for insert to authenticated with check ((select auth.uid())=user_id);
create policy learning_versions_owner_delete on public.degreesteps_learning_versions for delete to authenticated using ((select auth.uid())=user_id);

-- Quotas apply to direct REST writes as well as RPC calls. The definer trigger
-- is in a non-exposed schema and can never read another actor's workspace.
create function degreesteps_private.guard_learning_write() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare actor uuid := auth.uid(); row_json jsonb; row_owner uuid; row_count integer; row_limit integer; bucket bigint; next_count integer; before_bytes bigint:=0; after_bytes bigint:=0; next_bytes bigint;
begin
  row_owner := case when tg_op='DELETE' then old.user_id else new.user_id end;
  if tg_op='DELETE' and actor is null and pg_catalog.pg_trigger_depth()>1 then return old; end if;
  if actor is null or actor is distinct from row_owner then raise sqlstate 'PT403' using message='owner_mismatch'; end if;
  if tg_op='UPDATE' and (new.user_id<>old.user_id or new.id<>old.id) then raise sqlstate 'PT403' using message='owner_immutable'; end if;
  -- Saved versions are the student's process record: append-only, and the hash and word count are always computed here.
  if tg_table_name='degreesteps_learning_versions' then
    if tg_op='UPDATE' then raise sqlstate 'PT409' using message='version_immutable'; end if;
    if tg_op='INSERT' then
      new.content_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(new.content,'UTF8')),'hex');
      new.word_count:=coalesce(pg_catalog.array_length(pg_catalog.regexp_split_to_array(pg_catalog.btrim(new.content,E' \t\n\r'),E'\\s+'),1),0);
      if pg_catalog.btrim(new.content,E' \t\n\r')='' then new.word_count:=0; end if;
    end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,817231));
  if tg_table_name='degreesteps_learning_courses' and tg_op='UPDATE' then
    if new.title is distinct from old.title or new.provider is distinct from old.provider or new.syllabus is distinct from old.syllabus then
      if exists(select 1 from public.degreesteps_learning_projects where user_id=actor and course_id=old.id and active_until>(extract(epoch from clock_timestamp())*1000)::bigint) then raise sqlstate 'PT409' using message='run_in_progress'; end if;
      update public.degreesteps_learning_projects set status='draft',active_run_id=null,active_until=null,export_review=null,revision=revision+1 where user_id=actor and course_id=old.id;
    end if;
  end if;
  if tg_table_name='degreesteps_learning_projects' then
    if tg_op='INSERT' then new.export_review:=null;
    elsif tg_op='UPDATE' then
      if new.course_id is distinct from old.course_id or new.kind is distinct from old.kind or new.title is distinct from old.title or new.prompt is distinct from old.prompt or new.rubric is distinct from old.rubric or new.student_notes is distinct from old.student_notes or new.sources is distinct from old.sources or new.active_run_id is distinct from old.active_run_id or new.status='working' then
        new.export_review:=null;
      elsif new.artifact is distinct from old.artifact then
        -- Restoring the latest saved paper after review advice may attach a new
        -- attestation atomically. Every other artifact replacement clears it.
        if new.export_review is null or new.export_review is not distinct from old.export_review or new.status<>'ready' or new.artifact->>'action' is distinct from 'draft' or new.export_review->>'artifactDigest' is distinct from new.artifact->>'exportReviewDigest' or not exists(
          select 1 from public.degreesteps_learning_runs r where r.user_id=actor and r.project_id=new.id and r.id=new.last_run_id and r.status='completed' and r.action='draft' and r.artifact=new.artifact and r.id=(select h.id from public.degreesteps_learning_runs h where h.user_id=actor and h.project_id=new.id and h.status='completed' and h.action='draft' order by h.updated_at desc,h.id asc limit 1)
        ) then new.export_review:=null; end if;
      end if;
    end if;
    if tg_op<>'DELETE' then
      if new.export_review is not null then
        if new.kind<>'writing' or new.status<>'ready' or new.artifact->>'action' is distinct from 'draft' or new.artifact->'studentRevision'->'version' is distinct from '1'::jsonb or new.export_review->'version' is distinct from '1'::jsonb or new.export_review->>'artifactDigest' is distinct from new.artifact->>'exportReviewDigest' or new.export_review->'checks'->'assignment' is distinct from 'true'::jsonb or new.export_review->'checks'->'facts' is distinct from 'true'::jsonb or new.export_review->'checks'->'sources' is distinct from 'true'::jsonb or new.export_review->'checks'->'aiPolicy' is distinct from 'true'::jsonb or jsonb_typeof(new.export_review->'reflection') is distinct from 'string' or char_length(btrim(new.export_review->>'reflection')) not between 60 and 2000 then new.export_review:=null; end if;
      end if;
    end if;
  end if;
  if tg_op<>'DELETE' then
    bucket := floor(extract(epoch from clock_timestamp())/3600)::bigint;
    insert into degreesteps_private.learning_write_limits(user_id,hour_bucket,count) values(actor,bucket,1)
    on conflict(user_id) do update set hour_bucket=excluded.hour_bucket,count=case when learning_write_limits.hour_bucket=excluded.hour_bucket then learning_write_limits.count+1 else 1 end
    where learning_write_limits.hour_bucket<>excluded.hour_bucket or learning_write_limits.count<500 returning count into next_count;
    if next_count is null then raise sqlstate 'PT429' using message='write_limit'; end if;
  end if;
  if tg_op='INSERT' then
    if tg_table_name='degreesteps_learning_courses' then
      select count(*) into row_count from public.degreesteps_learning_courses where user_id=actor; row_limit:=50;
    elsif tg_table_name='degreesteps_learning_projects' then
      select count(*) into row_count from public.degreesteps_learning_projects where user_id=actor; row_limit:=100;
    elsif tg_table_name='degreesteps_learning_versions' then
      select count(*) into row_count from public.degreesteps_learning_versions where user_id=actor; row_limit:=2000;
      if row_count<row_limit and (select count(*) from public.degreesteps_learning_versions where user_id=actor and project_id=new.project_id)>=200 then row_count:=row_limit; end if;
    else
      select count(*) into row_count from public.degreesteps_learning_runs where user_id=actor; row_limit:=1200;
    end if;
    if row_count>=row_limit then raise sqlstate 'PT409' using message='workspace_limit'; end if;
  end if;
  if tg_op<>'DELETE' then
    new.updated_at := (extract(epoch from clock_timestamp())*1000)::bigint;
    if tg_op='INSERT' then new.created_at:=new.updated_at;
    else new.created_at:=old.created_at;
      if tg_table_name not in ('degreesteps_learning_runs','degreesteps_learning_versions') then
        if new.revision<>old.revision+1 then raise sqlstate 'PT409' using message='revision_conflict'; end if;
      end if;
    end if;
    -- Newly added columns at their defaults must not invent usage for legacy rows.
    row_json:=to_jsonb(new);
    if tg_table_name='degreesteps_learning_projects' then
      if new.export_review is null then row_json:=row_json-'export_review'; end if;
      if new.due_at is null then row_json:=row_json-'due_at'; end if;
      if new.graded then row_json:=row_json-'graded'; end if;
    elsif tg_table_name='degreesteps_learning_courses' then
      if new.plan_ref is null then row_json:=row_json-'plan_ref'; end if;
    end if;
    after_bytes:=octet_length(row_json::text);
  end if;
  if tg_op<>'INSERT' then
    row_json:=to_jsonb(old);
    if tg_table_name='degreesteps_learning_projects' then
      if old.export_review is null then row_json:=row_json-'export_review'; end if;
      if old.due_at is null then row_json:=row_json-'due_at'; end if;
      if old.graded then row_json:=row_json-'graded'; end if;
    elsif tg_table_name='degreesteps_learning_courses' then
      if old.plan_ref is null then row_json:=row_json-'plan_ref'; end if;
    end if;
    before_bytes:=octet_length(row_json::text);
  end if;
  -- The counter is updated transactionally under the same owner lock. Cascading
  -- course deletions reclaim all child bytes; deleting the portal profile itself
  -- cascades the counter too and must never recreate it during child deletion.
  if exists(select 1 from public.degreesteps_profiles where user_id=row_owner) then
    insert into degreesteps_private.learning_workspace_sizes(user_id,total_bytes) values(row_owner,greatest(0,after_bytes-before_bytes))
    on conflict(user_id) do update set total_bytes=greatest(0,learning_workspace_sizes.total_bytes+after_bytes-before_bytes)
    where greatest(0,learning_workspace_sizes.total_bytes+after_bytes-before_bytes)<=26214400 returning total_bytes into next_bytes;
    if next_bytes is null then raise sqlstate 'PT409' using message='workspace_limit'; end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function degreesteps_private.guard_learning_write() from public,anon,authenticated;
create trigger learning_courses_guard before insert or update or delete on public.degreesteps_learning_courses for each row execute function degreesteps_private.guard_learning_write();
create trigger learning_projects_guard before insert or update or delete on public.degreesteps_learning_projects for each row execute function degreesteps_private.guard_learning_write();
create trigger learning_runs_guard before insert or update or delete on public.degreesteps_learning_runs for each row execute function degreesteps_private.guard_learning_write();
create trigger learning_versions_guard before insert or update or delete on public.degreesteps_learning_versions for each row execute function degreesteps_private.guard_learning_write();

create function public.degreesteps_learning_mutate(p_actor_id uuid,p_operation text,p_id uuid default null,p_revision bigint default null,p_data jsonb default '{}') returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare actor uuid:=auth.uid(); v public.degreesteps_learning_versions; c public.degreesteps_learning_courses; p public.degreesteps_learning_projects; r public.degreesteps_learning_runs; base_r public.degreesteps_learning_runs; original_r public.degreesteps_learning_runs; stamp bigint:=(extract(epoch from clock_timestamp())*1000)::bigint; request_id uuid; latest_draft uuid; proposed_artifact jsonb; revision_meta jsonb; review_record jsonb; new_content text; base_content text; original_content text;
  trim_chars text:=chr(9)||chr(10)||chr(11)||chr(12)||chr(13)||chr(32)||chr(160)||chr(5760)||chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)||chr(8199)||chr(8200)||chr(8201)||chr(8202)||chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||chr(65279);
begin
  if actor is null then raise sqlstate 'PT401' using message='sign_in_required'; end if;
  if actor is distinct from p_actor_id then raise sqlstate 'PT403' using message='owner_mismatch'; end if;
  if jsonb_typeof(p_data)<>'object' then raise sqlstate 'PT400' using message='invalid_workspace'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,817231));
  if p_operation='course_create' then
    perform public.degreesteps_profile_get(actor);
    insert into public.degreesteps_learning_courses(user_id,title,provider,syllabus,plan_ref) values(actor,p_data->>'title',coalesce(p_data->>'provider',''),coalesce(p_data->>'syllabus',''),nullif(p_data->>'planRef','')) returning * into c; return to_jsonb(c);
  end if;
  if p_operation='delete_all' then
    if p_data->>'confirmation' is distinct from 'DELETE MY COURSE WORKSPACE' then raise sqlstate 'PT400' using message='confirmation_required'; end if;
    delete from public.degreesteps_learning_courses where user_id=actor; return jsonb_build_object('deleted',true);
  end if;
  if p_operation in ('course_update','course_delete') then
    select * into c from public.degreesteps_learning_courses where user_id=actor and id=p_id for update;
    if not found then raise sqlstate 'PT404' using message='course_not_found'; end if;
    if c.revision is distinct from p_revision then raise sqlstate 'PT409' using message='revision_conflict'; end if;
    if exists(select 1 from public.degreesteps_learning_projects where user_id=actor and course_id=p_id and active_until>stamp) then raise sqlstate 'PT409' using message='run_in_progress'; end if;
    if p_operation='course_delete' then delete from public.degreesteps_learning_courses where user_id=actor and id=p_id; return jsonb_build_object('deleted',true); end if;
    update public.degreesteps_learning_courses set title=coalesce(p_data->>'title',title),provider=coalesce(p_data->>'provider',provider),syllabus=coalesce(p_data->>'syllabus',syllabus),plan_ref=case when p_data ? 'planRef' then nullif(p_data->>'planRef','') else plan_ref end,revision=revision+1 where user_id=actor and id=p_id returning * into c;
    -- The course trigger invalidates child reviews for RPC and direct REST writes.
    return to_jsonb(c);
  end if;
  if p_operation='project_create' then
    insert into public.degreesteps_learning_projects(user_id,course_id,kind,title,prompt,rubric,student_notes,sources,due_at,graded) values(actor,(p_data->>'courseId')::uuid,p_data->>'kind',p_data->>'title',p_data->>'prompt',coalesce(p_data->>'rubric',''),coalesce(p_data->>'studentNotes',''),coalesce(p_data->'sources','[]'::jsonb),(p_data->>'dueAt')::bigint,coalesce((p_data->>'graded')::boolean,true)) returning * into p; return to_jsonb(p);
  end if;
  select * into p from public.degreesteps_learning_projects where user_id=actor and id=p_id for update;
  if not found then raise sqlstate 'PT404' using message='project_not_found'; end if;
  -- The student's own saved writing. Append-only and independent of the assignment revision, so saving never conflicts with an edit; the guard computes the hash and word count.
  if p_operation='version_create' then
    if p.kind not in ('writing','discussion') then raise sqlstate 'PT400' using message='invalid_workspace'; end if;
    insert into public.degreesteps_learning_versions(user_id,project_id,content,origin) values(actor,p_id,coalesce(p_data->>'content',''),coalesce(p_data->>'origin','typed')) returning * into v;
    return to_jsonb(v)-'content';
  end if;
  if p_operation='version_delete' then
    delete from public.degreesteps_learning_versions where user_id=actor and project_id=p_id and id=(p_data->>'versionId')::uuid;
    if not found then raise sqlstate 'PT404' using message='version_not_found'; end if;
    return jsonb_build_object('deleted',true);
  end if;
  if p_operation='run_claim' then
    request_id := (p_data->>'requestId')::uuid;
    select * into r from public.degreesteps_learning_runs where user_id=actor and id=request_id;
    if found then
      if r.project_id<>p_id or r.action<>p_data->>'action' then raise sqlstate 'PT409' using message='request_conflict'; end if;
      if r.status='completed' then return jsonb_build_object('project',to_jsonb(p),'run',to_jsonb(r),'replayed',true); end if;
      if r.status='working' and p.active_run_id=request_id and p.active_until>stamp then raise sqlstate 'PT409' using message='run_in_progress'; end if;
    end if;
    if p.revision is distinct from p_revision then raise sqlstate 'PT409' using message='revision_conflict'; end if;
    if p.active_until>stamp then raise sqlstate 'PT409' using message='run_in_progress'; end if;
    if p.active_run_id is not null then update public.degreesteps_learning_runs set status='failed',error_code='run_expired' where user_id=actor and id=p.active_run_id and status='working'; end if;
    insert into public.degreesteps_learning_runs(user_id,id,project_id,action,message,status) values(actor,request_id,p_id,p_data->>'action',coalesce(p_data->>'message',''),'working') on conflict(user_id,id) do update set status='working',error_code=null,artifact=null,message=excluded.message;
    update public.degreesteps_learning_projects set status='working',active_run_id=request_id,active_until=stamp+360000,export_review=null,revision=revision+1 where user_id=actor and id=p_id returning * into p;
    return jsonb_build_object('project',to_jsonb(p),'replayed',false);
  end if;
  if p_operation in ('run_finish','run_fail') then
    request_id := (p_data->>'requestId')::uuid;
    if p.active_run_id is distinct from request_id or p.revision is distinct from p_revision then raise sqlstate 'PT409' using message='revision_conflict'; end if;
    if p_operation='run_finish' then
      update public.degreesteps_learning_runs set status='completed',artifact=p_data->'artifact',error_code=null where user_id=actor and id=request_id and project_id=p_id and status='working';
      if not found then raise sqlstate 'PT409' using message='request_conflict'; end if;
      update public.degreesteps_learning_projects set artifact=p_data->'artifact',export_review=null,status='ready',active_run_id=null,active_until=null,last_run_id=request_id,revision=revision+1 where user_id=actor and id=p_id returning * into p;
    else
      update public.degreesteps_learning_runs set status='failed',error_code=coalesce(p_data->>'errorCode','generation_failed') where user_id=actor and id=request_id and project_id=p_id;
      update public.degreesteps_learning_projects set status=case when artifact is null then 'draft' else 'ready' end,export_review=null,active_run_id=null,active_until=null,revision=revision+1 where user_id=actor and id=p_id returning * into p;
    end if;
    return to_jsonb(p);
  end if;
  if p.revision is distinct from p_revision then raise sqlstate 'PT409' using message='revision_conflict'; end if;
  if p.active_until>stamp then raise sqlstate 'PT409' using message='run_in_progress'; end if;
  if p_operation='student_draft_save' then
    proposed_artifact:=p_data->'artifact'; revision_meta:=proposed_artifact->'studentRevision';
    if p.kind<>'writing' or jsonb_typeof(proposed_artifact) is distinct from 'object' or proposed_artifact->>'action' is distinct from 'draft' or jsonb_typeof(proposed_artifact->'content') is distinct from 'string' or char_length(proposed_artifact->>'content') not between 1 and 48000 or octet_length(proposed_artifact::text)>300000 or jsonb_typeof(revision_meta) is distinct from 'object' or revision_meta->'version' is distinct from '1'::jsonb or coalesce(p_data->>'requestId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' or coalesce(p_data->>'baseRunId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' or coalesce(revision_meta->>'baseRunId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' or coalesce(revision_meta->>'baseContentDigest','') !~ '^sha256:[a-f0-9]{64}$' or coalesce(revision_meta->>'contentDigest','') !~ '^sha256:[a-f0-9]{64}$' or coalesce(proposed_artifact->>'exportReviewDigest','') !~ '^sha256:[a-f0-9]{64}$' or jsonb_typeof(revision_meta->'changesSummary') is distinct from 'string' or char_length(btrim(revision_meta->>'changesSummary',trim_chars)) not between 60 and 2000 or jsonb_typeof(revision_meta->'editedAt') is distinct from 'number' or coalesce(revision_meta->>'editedAt','') !~ '^[0-9]{1,16}$' then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    if (revision_meta->>'editedAt')::numeric>9007199254740991 then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    request_id:=(p_data->>'requestId')::uuid;
    if exists(select 1 from public.degreesteps_learning_runs where user_id=actor and id=request_id) then raise sqlstate 'PT409' using message='request_conflict'; end if;
    select * into base_r from public.degreesteps_learning_runs where user_id=actor and project_id=p_id and id=(p_data->>'baseRunId')::uuid and action='draft' and status='completed';
    if not found then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    select id into latest_draft from public.degreesteps_learning_runs where user_id=actor and project_id=p_id and action='draft' and status='completed' order by updated_at desc,id asc limit 1;
    if base_r.id is distinct from latest_draft then raise sqlstate 'PT409' using message='stale_export_review'; end if;
    select * into original_r from public.degreesteps_learning_runs where user_id=actor and project_id=p_id and id=(revision_meta->>'baseRunId')::uuid and action='draft' and status='completed';
    if not found then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    new_content:=btrim(replace(proposed_artifact->>'content',E'\r\n',E'\n'),trim_chars);
    base_content:=btrim(replace(base_r.artifact->>'content',E'\r\n',E'\n'),trim_chars);
    original_content:=btrim(replace(original_r.artifact->>'content',E'\r\n',E'\n'),trim_chars);
    if new_content='' or new_content is not distinct from base_content or new_content is not distinct from original_content then raise sqlstate 'PT400' using message='student_revision_needed'; end if;
    if revision_meta->>'contentDigest' is distinct from 'sha256:'||encode(sha256(convert_to(new_content,'UTF8')),'hex') or revision_meta->>'baseContentDigest' is distinct from 'sha256:'||encode(sha256(convert_to(original_content,'UTF8')),'hex') then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    if jsonb_typeof(base_r.artifact->'studentRevision')='object' then
      if base_r.artifact->'studentRevision'->'version' is distinct from '1'::jsonb or base_r.artifact->'studentRevision'->>'baseRunId' is distinct from revision_meta->>'baseRunId' or base_r.artifact->'studentRevision'->>'baseContentDigest' is distinct from revision_meta->>'baseContentDigest' then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    elsif original_r.id is distinct from base_r.id then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    -- Readiness issues remain in the saved artifact. They never discard student prose.
    insert into public.degreesteps_learning_runs(user_id,id,project_id,action,message,status,artifact) values(actor,request_id,p_id,'draft','Student revision saved','completed',proposed_artifact);
    update public.degreesteps_learning_projects set artifact=proposed_artifact,export_review=null,status='ready',active_run_id=null,active_until=null,last_run_id=request_id,revision=revision+1 where user_id=actor and id=p_id returning * into p;
    return to_jsonb(p);
  end if;
  if p_operation='export_review_save' then
    review_record:=p_data->'exportReview';
    if p.kind<>'writing' or p.status='draft' then raise sqlstate 'PT400' using message='student_revision_needed'; end if;
    if coalesce(p_data->>'baseRunId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise sqlstate 'PT400' using message='invalid_export_review'; end if;
    select * into base_r from public.degreesteps_learning_runs where user_id=actor and project_id=p_id and id=(p_data->>'baseRunId')::uuid and action='draft' and status='completed';
    if not found then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    select id into latest_draft from public.degreesteps_learning_runs where user_id=actor and project_id=p_id and action='draft' and status='completed' order by updated_at desc,id asc limit 1;
    if base_r.id is distinct from latest_draft then raise sqlstate 'PT409' using message='stale_export_review'; end if;
    if base_r.artifact->>'action' is distinct from 'draft' or base_r.artifact->'studentRevision'->'version' is distinct from '1'::jsonb or coalesce(base_r.artifact->>'exportReviewDigest','') !~ '^sha256:[a-f0-9]{64}$' then raise sqlstate 'PT400' using message='student_revision_needed'; end if;
    base_content:=btrim(replace(base_r.artifact->>'content',E'\r\n',E'\n'),trim_chars);
    if base_r.artifact->'studentRevision'->>'contentDigest' is distinct from 'sha256:'||encode(sha256(convert_to(base_content,'UTF8')),'hex') or coalesce(base_r.artifact->'studentRevision'->>'baseContentDigest','') !~ '^sha256:[a-f0-9]{64}$' or coalesce(base_r.artifact->'studentRevision'->>'baseRunId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise sqlstate 'PT400' using message='invalid_student_revision'; end if;
    if jsonb_typeof(review_record) is distinct from 'object' or octet_length(review_record::text)>16000 or review_record->'version' is distinct from '1'::jsonb or coalesce(review_record->>'artifactDigest','') !~ '^sha256:[a-f0-9]{64}$' or jsonb_typeof(review_record->'checks') is distinct from 'object' or review_record->'checks'->'assignment' is distinct from 'true'::jsonb or review_record->'checks'->'facts' is distinct from 'true'::jsonb or review_record->'checks'->'sources' is distinct from 'true'::jsonb or review_record->'checks'->'aiPolicy' is distinct from 'true'::jsonb or (review_record->'checks')-array['assignment','facts','sources','aiPolicy'] is distinct from '{}'::jsonb or jsonb_typeof(review_record->'reflection') is distinct from 'string' or char_length(btrim(review_record->>'reflection',trim_chars)) not between 60 and 2000 or jsonb_typeof(review_record->'reviewedAt') is distinct from 'number' or coalesce(review_record->>'reviewedAt','') !~ '^[0-9]{1,16}$' or review_record-array['version','artifactDigest','checks','reflection','reviewedAt'] is distinct from '{}'::jsonb then raise sqlstate 'PT400' using message='invalid_export_review'; end if;
    if review_record->>'artifactDigest' is distinct from base_r.artifact->>'exportReviewDigest' then raise sqlstate 'PT409' using message='stale_export_review'; end if;
    if (review_record->>'reviewedAt')::numeric>9007199254740991 then raise sqlstate 'PT400' using message='invalid_export_review'; end if;
    update public.degreesteps_learning_projects set artifact=base_r.artifact,export_review=review_record,status='ready',active_run_id=null,active_until=null,last_run_id=base_r.id,revision=revision+1 where user_id=actor and id=p_id returning * into p;
    return to_jsonb(p);
  end if;
  -- Due date and graded/practice tag. Neither changes the work, so neither clears a review or a draft.
  if p_operation='project_schedule' then
    if p.revision is distinct from p_revision then raise sqlstate 'PT409' using message='revision_conflict'; end if;
    if p.active_until>stamp then raise sqlstate 'PT409' using message='run_in_progress'; end if;
    if p_data ? 'graded' and jsonb_typeof(p_data->'graded')<>'boolean' then raise sqlstate 'PT400' using message='invalid_workspace'; end if;
    if p_data ? 'dueAt' and jsonb_typeof(p_data->'dueAt') not in ('number','null') then raise sqlstate 'PT400' using message='invalid_workspace'; end if;
    update public.degreesteps_learning_projects set due_at=case when p_data ? 'dueAt' then (p_data->>'dueAt')::bigint else due_at end,graded=coalesce((p_data->>'graded')::boolean,graded),revision=revision+1 where user_id=actor and id=p_id returning * into p; return to_jsonb(p);
  end if;
  if p_operation='project_delete' then delete from public.degreesteps_learning_projects where user_id=actor and id=p_id; return jsonb_build_object('deleted',true); end if;
  if p_operation='project_update' then
    update public.degreesteps_learning_projects set title=coalesce(p_data->>'title',title),prompt=coalesce(p_data->>'prompt',prompt),rubric=coalesce(p_data->>'rubric',rubric),student_notes=coalesce(p_data->>'studentNotes',student_notes),sources=coalesce(p_data->'sources',sources),export_review=null,status='draft',active_run_id=null,active_until=null,revision=revision+1 where user_id=actor and id=p_id returning * into p; return to_jsonb(p);
  end if;
  raise sqlstate 'PT400' using message='invalid_operation';
end;
$$;
revoke all on function public.degreesteps_learning_mutate(uuid,text,uuid,bigint,jsonb) from public,anon;
grant execute on function public.degreesteps_learning_mutate(uuid,text,uuid,bigint,jsonb) to authenticated;

-- Publish the added column to PostgREST after the DDL transaction commits.
notify pgrst, 'reload schema';
