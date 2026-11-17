-- Example policies for the four roles. A pattern to copy, not a migration to apply as it is:
-- the tables and buckets here stand for a project's own.
--
-- Access is set per role, never per person. Each row of the project's access table becomes
-- the policies below: one policy per table (or bucket) and operation, naming the roles that
-- row allows. In this example project:
--   control (runs)          owner starts and reads; contributor reads
--   review  (QA verdicts)   owner and reviewer; a reviewer writes only their own rows
--   shown   (results)       every role reads; nobody writes from the browser
--   files   (Storage)       run logs: owner and contributor; result files: every role
--
-- Every table follows the same four steps:
--   1. revoke everything from anon, authenticated and service_role
--   2. enable row-level security
--   3. grant each database role only the operations it needs: `authenticated` what a policy
--      covers, `service_role` what server code writes. The secret key skips policies, not
--      grants.
--   4. one policy per operation, naming the roles. `owner` is named like any other role: a
--      policy that leaves it out closes the table to the owner too.
-- Write the function as `(select access.my_role())`: the select lets Postgres run it once per
-- statement instead of once per row.

-- Control: runs.
create table public.runs (
    id         bigint generated always as identity primary key,
    started_by uuid not null references auth.users (id),
    note       text not null default ''
);
revoke all on public.runs from anon, authenticated, service_role;
alter table public.runs enable row level security;
grant select, insert on public.runs to authenticated;
grant select, update on public.runs to service_role;

create policy runs_select on public.runs for select to authenticated
    using ((select access.my_role()) in ('owner', 'contributor'));
create policy runs_insert on public.runs for insert to authenticated
    with check ((select access.my_role()) = 'owner' and started_by = (select auth.uid()));

-- Review: QA verdicts. The reviewer is recorded by user id, never by a name they can change.
create table public.qa_reviews (
    id          bigint generated always as identity primary key,
    item_id     bigint not null,
    verdict     text not null,
    reviewer_id uuid not null references auth.users (id)
);
revoke all on public.qa_reviews from anon, authenticated, service_role;
alter table public.qa_reviews enable row level security;
grant select, insert, update, delete on public.qa_reviews to authenticated;
grant select on public.qa_reviews to service_role;

create policy qa_reviews_select on public.qa_reviews for select to authenticated
    using ((select access.my_role()) in ('owner', 'reviewer'));
create policy qa_reviews_insert on public.qa_reviews for insert to authenticated
    with check ((select access.my_role()) in ('owner', 'reviewer')
                and reviewer_id = (select auth.uid()));
-- A reviewer changes only their own rows and cannot hand one to someone else. An owner may
-- correct or delete any row.
create policy qa_reviews_update on public.qa_reviews for update to authenticated
    using ((select access.my_role()) = 'owner'
           or ((select access.my_role()) = 'reviewer' and reviewer_id = (select auth.uid())))
    with check ((select access.my_role()) = 'owner' or reviewer_id = (select auth.uid()));
create policy qa_reviews_delete on public.qa_reviews for delete to authenticated
    using ((select access.my_role()) = 'owner');

-- Shown: results. Read-only for people. A task writes them with the secret key, which needs
-- the grant below and no policy.
create table public.results (
    id      bigint generated always as identity primary key,
    item_id bigint not null,
    summary text not null
);
revoke all on public.results from anon, authenticated, service_role;
alter table public.results enable row level security;
grant select on public.results to authenticated;
grant select, insert, update, delete on public.results to service_role;

create policy results_select on public.results for select to authenticated
    using ((select access.my_role()) in ('owner', 'contributor', 'reviewer', 'guest'));

-- Files. Supabase Storage keeps one row per file in `storage.objects`, with row-level security
-- already on and no policy, so a new bucket is closed to everyone but the secret key. A bucket
-- is private (`public = false`): a public one serves its files to anyone, with no check.
-- One policy per bucket and operation, naming the roles. Reading and downloading need
-- `select`. Uploading needs `insert`, and replacing a file needs `select` and `update` too.
-- Here people only read: a task writes the files with the secret key.
insert into storage.buckets (id, name, public) values
    ('run-logs',     'run-logs',     false),
    ('result-files', 'result-files', false);

create policy run_logs_read on storage.objects for select to authenticated
    using (bucket_id = 'run-logs'
           and (select access.my_role()) in ('owner', 'contributor'));
create policy result_files_read on storage.objects for select to authenticated
    using (bucket_id = 'result-files'
           and (select access.my_role()) in ('owner', 'contributor', 'reviewer', 'guest'));
