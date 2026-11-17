-- The parts of a Supabase database the access migration touches, for a plain local Postgres.
-- auth.uid() and auth.jwt() read the request's claims the way Supabase's do.
create role anon nologin;
create role authenticated nologin;
create role supabase_auth_admin nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text,
                         raw_user_meta_data jsonb, raw_app_meta_data jsonb);
create function auth.jwt() returns jsonb language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$
    select (auth.jwt() ->> 'sub')::uuid $$;
grant usage on schema auth to anon, authenticated, supabase_auth_admin, service_role;
grant execute on all functions in schema auth to anon, authenticated, supabase_auth_admin, service_role;
grant references on auth.users to public;

grant usage on schema public to anon, authenticated, service_role;

-- Storage as Supabase ships it: every API role holds the table rights, and row-level security
-- with no policy is what keeps the files closed.
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false);
create table storage.objects (id uuid primary key default gen_random_uuid(),
                              bucket_id text references storage.buckets (id), name text);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.buckets, storage.objects to anon, authenticated, service_role;

-- run.sh applies everything twice. With `loose` on, anon, authenticated and the secret key get
-- every new public table and function, as older Supabase projects do. With it off they get
-- nothing by default, as newer ones do. The migration and the policies must hold in both.
\if :loose
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
\endif
