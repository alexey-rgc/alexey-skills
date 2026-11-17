-- Proves the access migration and the example policies: what each role can do and, above all,
-- what it cannot. Each check prints "ok: …" or stops the run with "FAIL: …".
\set ON_ERROR_STOP 1
\set QUIET 1
create schema t;
create function t.ok(pass boolean, what text) returns text language plpgsql as $$
begin
    if not coalesce(pass, false) then raise exception 'FAIL: %', what; end if;
    return 'ok: ' || what;
end $$;
-- Runs a statement that must be refused. Passes only on a permission error.
create function t.denied(stmt text, what text) returns text language plpgsql as $$
begin
    begin
        execute stmt;
    exception when insufficient_privilege then
        return 'ok: ' || what;
    end;
    raise exception 'FAIL: % (the statement was allowed)', what;
end $$;
-- Signs in as a person for the rest of the transaction.
create function t.as_user(uid uuid) returns void language sql as $$
    select set_config('request.jwt.claims',
        json_build_object('sub', uid, 'role', 'authenticated', 'email', uid || '@x')::text, true) $$;
-- Signs in with a token that claims a role it was never given.
create function t.as_user_claiming(uid uuid, claimed text) returns void language sql as $$
    select set_config('request.jwt.claims',
        json_build_object('sub', uid, 'role', 'authenticated', 'user_role', claimed)::text, true) $$;
grant usage on schema t to public;
grant execute on all functions in schema t to public;

\set owner       '''00000000-0000-0000-0000-00000000000a'''
\set contributor '''00000000-0000-0000-0000-00000000000b'''
\set reviewer    '''00000000-0000-0000-0000-00000000000c'''
\set reviewer2   '''00000000-0000-0000-0000-00000000000d'''
\set guest       '''00000000-0000-0000-0000-00000000000e'''
\set nobody      '''00000000-0000-0000-0000-00000000000f'''

insert into auth.users (id, email)
select v::uuid, v || '@x' from unnest(array[:owner, :contributor, :reviewer, :reviewer2, :guest, :nobody]) v;

-- Granting goes through the one function, as the secret key.
set role service_role;
select public.set_user_role(:owner, 'owner');
select public.set_user_role(:contributor, 'contributor', :owner);
select public.set_user_role(:reviewer, 'reviewer', :owner);
select public.set_user_role(:reviewer2, 'reviewer', :owner);
select public.set_user_role(:guest, 'guest', :owner);
reset role;

insert into public.runs (started_by, note) values (:owner, 'run 1'), (:owner, 'run 2');
insert into public.results (item_id, summary) values (1, 'result 1');
insert into public.qa_reviews (item_id, verdict, reviewer_id) values (1, 'same', :reviewer2);
insert into storage.objects (bucket_id, name) values ('run-logs', 'run-1.log'), ('result-files', 'result-1.csv');

\set QUIET 0

-- Owner: everything.
begin; set local role authenticated; select t.as_user(:owner);
select t.ok(public.my_access() ->> 'role' = 'owner', 'owner: my_access reads the role from the table');
select t.ok((select count(*) from public.runs) = 2, 'owner: sees runs');
insert into public.runs (started_by) values (:owner);
select t.ok((select count(*) from public.runs) = 3, 'owner: starts a run');
select t.ok((select count(*) from public.qa_reviews) = 1, 'owner: sees reviews');
select t.ok((select count(*) from public.results) = 1, 'owner: sees results');
update public.qa_reviews set verdict = 'corrected' where reviewer_id = :reviewer2;
select t.ok((select count(*) from public.qa_reviews where verdict = 'corrected') = 1,
            'owner: corrects another person''s verdict');
select t.ok((select count(*) from public.list_people()) = 5, 'owner: lists the people who hold a role');
select t.denied($$update public.runs set note = 'x'$$, 'owner: cannot change a run from the browser (no grant)');
select t.denied('truncate public.runs', 'owner: cannot truncate a table');
select t.denied('select 1 from access.user_roles', 'owner: cannot read access.user_roles directly');
select t.ok((select count(*) from storage.objects) = 2, 'owner: reads the files in both buckets');
select t.denied($$insert into storage.objects (bucket_id, name) values ('run-logs', 'x.log')$$,
                'owner: cannot upload a file from the browser (no policy)');
select t.denied($$select public.set_user_role('00000000-0000-0000-0000-00000000000f', 'owner')$$,
                'owner: cannot grant a role from the browser session');
rollback;

-- Contributor: what this project's policies open to the role. Here: reads runs, results and
-- both buckets; starts nothing; no reviews.
begin; set local role authenticated; select t.as_user(:contributor);
select t.ok(public.my_access() ->> 'role' = 'contributor', 'contributor: my_access reads contributor');
select t.ok((select count(*) from public.runs) = 2, 'contributor: sees runs');
select t.denied($$insert into public.runs (started_by) values ('00000000-0000-0000-0000-00000000000b')$$,
                'contributor: cannot start a run');
select t.ok((select count(*) from public.qa_reviews) = 0, 'contributor: sees no reviews');
select t.denied($$insert into public.qa_reviews (item_id, verdict, reviewer_id) values (9, 'same', '00000000-0000-0000-0000-00000000000b')$$,
                'contributor: cannot write a review');
select t.ok((select count(*) from public.results) = 1, 'contributor: sees results');
select t.ok((select count(*) from storage.objects) = 2, 'contributor: reads the files in both buckets');
select t.denied('select * from public.list_people()', 'contributor: cannot list people');
select t.denied($$update access.user_roles set role = 'owner'$$, 'contributor: cannot change a role in the table');
select t.denied($$select public.set_user_role('00000000-0000-0000-0000-00000000000b', 'owner')$$,
                'contributor: cannot grant themselves a role');
rollback;

-- Reviewer: the review tables and what is shown. No control, no runs.
begin; set local role authenticated; select t.as_user(:reviewer);
select t.ok(public.my_access() ->> 'role' = 'reviewer', 'reviewer: my_access reads reviewer');
select t.ok((select count(*) from public.runs) = 0, 'reviewer: sees no runs');
select t.denied($$insert into public.runs (started_by) values ('00000000-0000-0000-0000-00000000000c')$$,
                'reviewer: cannot start a run');
select t.ok((select count(*) from public.qa_reviews) = 1, 'reviewer: reads reviews');
insert into public.qa_reviews (item_id, verdict, reviewer_id) values (2, 'different', :reviewer);
select t.ok((select count(*) from public.qa_reviews) = 2, 'reviewer: writes their own review');
select t.denied($$insert into public.qa_reviews (item_id, verdict, reviewer_id) values (3, 'same', '00000000-0000-0000-0000-00000000000d')$$,
                'reviewer: cannot write a review in another person''s name');
update public.qa_reviews set verdict = 'changed' where reviewer_id = :reviewer2;
select t.ok((select count(*) from public.qa_reviews where verdict = 'changed') = 0,
            'reviewer: cannot change another reviewer''s verdict');
select t.denied($$update public.qa_reviews set reviewer_id = '00000000-0000-0000-0000-00000000000d' where reviewer_id = '00000000-0000-0000-0000-00000000000c'$$,
                'reviewer: cannot hand their review to someone else');
delete from public.qa_reviews;
select t.ok((select count(*) from public.qa_reviews) = 2, 'reviewer: cannot delete reviews');
select t.denied('select * from public.list_people()', 'reviewer: cannot list people');
select t.ok(not has_function_privilege('authenticated', 'access.custom_access_token_hook(jsonb)', 'execute'),
            'a signed-in person holds no right to run the token hook');
select t.ok((select count(*) from public.results) = 1, 'reviewer: sees results');
select t.ok((select count(*) from storage.objects where bucket_id = 'result-files') = 1, 'reviewer: reads result files');
select t.ok((select count(*) from storage.objects where bucket_id = 'run-logs') = 0, 'reviewer: reads no run logs');
select t.denied($$select access.custom_access_token_hook('{}')$$, 'reviewer: cannot run the token hook');
rollback;

-- Guest: reads what is shown. Writes nothing.
begin; set local role authenticated; select t.as_user(:guest);
select t.ok((select count(*) from public.results) = 1, 'guest: reads results');
select t.ok((select count(*) from public.runs) = 0, 'guest: sees no runs');
select t.ok((select count(*) from public.qa_reviews) = 0, 'guest: sees no reviews');
select t.denied($$insert into public.results (item_id, summary) values (9, 'x')$$, 'guest: cannot write results');
select t.denied($$insert into public.qa_reviews (item_id, verdict, reviewer_id) values (9, 'same', '00000000-0000-0000-0000-00000000000e')$$,
                'guest: cannot write a review');
select t.denied($$insert into public.runs (started_by) values ('00000000-0000-0000-0000-00000000000e')$$,
                'guest: cannot start a run');
select t.denied($$update public.results set summary = 'x'$$, 'guest: cannot change results');
select t.denied('delete from public.results', 'guest: cannot delete results');
select t.ok((select count(*) from storage.objects where bucket_id = 'result-files') = 1, 'guest: reads result files');
select t.ok((select count(*) from storage.objects where bucket_id = 'run-logs') = 0, 'guest: reads no run logs');
select t.denied($$insert into storage.objects (bucket_id, name) values ('result-files', 'x.csv')$$,
                'guest: cannot upload a file');
delete from storage.objects;
select t.ok((select count(*) from storage.objects) = 1, 'guest: cannot delete a file');
rollback;

-- A token that claims a role proves nothing: the tables decide.
begin; set local role authenticated; select t.as_user_claiming(:guest, 'owner');
select t.ok((select count(*) from public.runs) = 0, 'guest whose token claims owner: sees no runs');
select t.ok(public.my_access() ->> 'role' = 'guest', 'guest whose token claims owner: my_access says guest');
select t.denied('select * from public.list_people()', 'guest whose token claims owner: cannot list people');
rollback;

-- Signed in with no role: refused, and sees nothing.
begin; set local role authenticated; select t.as_user(:nobody);
select t.denied('select public.my_access()', 'no role: my_access refuses');
select t.ok((select access.my_role()) is null, 'no role: my_role is null');
select t.ok((select count(*) from public.runs) + (select count(*) from public.qa_reviews)
            + (select count(*) from public.results) + (select count(*) from storage.objects) = 0,
            'no role: sees no rows and no files anywhere');
rollback;

-- Not signed in.
begin; set local role anon;
select t.denied('select public.my_access()', 'anon: cannot call my_access');
select t.denied('select access.my_role()', 'anon: cannot call access.my_role');
select t.ok((select count(*) from storage.objects) = 0, 'anon: sees no files');
select t.denied('select * from public.list_people()', 'anon: cannot list people');
select t.denied('select 1 from public.results', 'anon: cannot read a table');
select t.denied($$select public.set_user_role('00000000-0000-0000-0000-00000000000f', 'owner')$$,
                'anon: cannot grant a role');
rollback;

-- Supabase Auth's hook.
begin; set local role supabase_auth_admin;
select t.ok(access.custom_access_token_hook(
    '{"user_id":"00000000-0000-0000-0000-00000000000c","claims":{"sub":"x","aud":"authenticated"}}')
    #>> '{claims,user_role}' = 'reviewer', 'token hook adds user_role');
select t.ok(access.custom_access_token_hook(
    '{"user_id":"00000000-0000-0000-0000-00000000000c","claims":{"sub":"x","aud":"authenticated"}}')
    #>> '{claims,aud}' = 'authenticated', 'token hook keeps the other claims');
select t.ok(access.custom_access_token_hook(
    '{"user_id":"00000000-0000-0000-0000-00000000000f","claims":{"sub":"x"}}')
    -> 'claims' -> 'user_role' = 'null'::jsonb, 'token hook gives user_role null to a person with no role');
rollback;

-- Granting, as the secret key.
set role service_role;
do $$ begin perform public.set_user_role('00000000-0000-0000-0000-00000000000f', 'admin');
    raise exception 'FAIL: an unknown role was accepted';
exception when foreign_key_violation then raise notice 'ok: an unknown role is refused'; end $$;
do $$ begin perform public.set_user_role('00000000-0000-0000-0000-00000000000a', 'guest');
    raise exception 'FAIL: the only owner was demoted';
exception when invalid_parameter_value then raise notice 'ok: the only owner cannot be demoted'; end $$;
do $$ begin perform public.set_user_role('00000000-0000-0000-0000-00000000000a', null);
    raise exception 'FAIL: the only owner was removed';
exception when invalid_parameter_value then raise notice 'ok: the only owner cannot be removed'; end $$;
select t.denied('select 1 from access.user_roles', 'the secret key cannot read access.user_roles directly');
select t.denied($$insert into public.runs (started_by) values ('00000000-0000-0000-0000-00000000000a')$$,
                'the secret key holds only the grants it was given');
begin;
insert into public.results (item_id, summary) values (2, 'written by a task');
select t.ok((select count(*) from public.results) = 2, 'the secret key writes results');
rollback;
select public.set_user_role(:guest, 'contributor');
reset role;

begin; set local role authenticated; select t.as_user(:guest);
select t.ok((select count(*) from public.runs) = 2, 'a new role holds from the next statement');
rollback;

set role service_role;
select public.set_user_role(:contributor, 'guest');
reset role;
begin; set local role authenticated; select t.as_user(:contributor);
select t.ok((select count(*) from public.runs) = 0, 'a lowered role holds from the next statement');
select t.ok((select count(*) from storage.objects where bucket_id = 'run-logs') = 0,
            'a lowered role loses the files with it');
rollback;

set role service_role;
select public.set_user_role(:reviewer, null);
reset role;
begin; set local role authenticated; select t.as_user(:reviewer);
select t.denied('select public.my_access()', 'a removed role is refused at once');
select t.ok((select count(*) from public.qa_reviews) = 0, 'a removed role reads nothing');
rollback;

-- Inventory: nothing in the two schemas is left open, whatever the project's defaults.
select t.ok(not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'access') and c.relkind = 'r' and not c.relrowsecurity),
    'every table in public and access has row-level security on');
select t.ok(not exists (select 1 from storage.buckets where public),
            'no Storage bucket is public');
select t.ok(not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'access') and c.relkind in ('r', 'v', 'm')
      and has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate')),
    'anon holds no right on any table or view in public and access');
select t.ok(not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'access')
      and has_function_privilege('anon', p.oid, 'execute')
      and (p.prosecdef or n.nspname = 'access')),
    'anon can run no function in access and no security definer function in public');
select t.ok(not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'access' and c.relkind = 'r'
      and (has_table_privilege('authenticated', c.oid, 'select, insert, update, delete')
           or has_table_privilege('service_role', c.oid, 'select, insert, update, delete'))),
    'neither a signed-in person nor the secret key holds a right on an access table');
