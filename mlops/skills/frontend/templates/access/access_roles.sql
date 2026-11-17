-- Access roles for a Supabase project.
-- Copy to supabase/migrations/<timestamp>_access_roles.sql and leave it as it is.
-- A project adds its own policies, one set per role (see example_policies.sql).
--
-- Supabase Auth says who a person is. These tables say what they may do. Our SQL never writes
-- to the `auth` schema. The tables sit in their own schema, `access`, which the Data API does
-- not expose. Everything outside asks the functions below.
--
-- Two Auth settings belong with this migration, because every signed-in person becomes the
-- database role `authenticated`. In supabase/config.toml, and the same two switches on a
-- hosted project under Authentication:
--   [auth]
--   enable_signup = false
--   enable_anonymous_sign_ins = false

create schema if not exists access;

-- 1. The four roles. Their meaning is fixed across projects (references/access-and-roles.md).
--    What each role reaches in one project is written in that project's policies, on its
--    tables and on its files in Storage. Nobody has an access of their own.
create table access.roles (
    slug        text primary key check (slug ~ '^[a-z][a-z0-9_]*$'),
    label       text not null,
    description text not null default ''
);

insert into access.roles (slug, label, description) values
    ('owner',       'Owner',       'Full access: every screen and action, and granting roles'),
    ('contributor', 'Contributor', 'The areas this project opens to contributors'),
    ('reviewer',    'Reviewer',    'Reads and writes the review tables; no control, runs or spend'),
    ('guest',       'Guest',       'Reads the parts the project opens to guests; writes nothing');

-- 2. Who holds which role: one row per person. No row means no access.
create table access.user_roles (
    user_id    uuid primary key references auth.users (id) on delete cascade,
    role       text not null references access.roles (slug) on update cascade,
    granted_at timestamptz not null default now(),
    granted_by uuid references auth.users (id) on delete set null
);

alter table access.roles      enable row level security;
alter table access.user_roles enable row level security;

-- Nobody reads or writes these tables directly except the `postgres` login and Supabase
-- Auth's hook in section 4. The secret key cannot either: it has no grant here, and that is
-- intended. It goes through the function in section 6.
revoke all on all tables in schema access from public, anon, authenticated, service_role;

-- 3. The one question a policy asks: the caller's role, or null when they hold none. It
--    answers from the table, so a change of role holds from the next statement.
--      using ((select access.my_role()) in ('owner', 'contributor'))
create function access.my_role() returns text
language sql stable security definer set search_path = '' as $$
    select ur.role from access.user_roles ur where ur.user_id = (select auth.uid())
$$;

-- 4. A copy of the role inside the access token, as the claim `user_role`. Supabase Auth calls
--    this function each time it issues or refreshes a token (Custom Access Token Hook). The
--    copy is as old as the token, so it decides only what a screen shows. Nothing that reads
--    or changes data trusts it. Turn the hook on in supabase/config.toml, and on a hosted
--    project under Authentication, Hooks:
--      [auth.hook.custom_access_token]
--      enabled = true
--      uri = "pg-functions://postgres/access/custom_access_token_hook"
create function access.custom_access_token_hook(event jsonb) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_set(event, '{claims,user_role}',
                     coalesce(to_jsonb((select ur.role from access.user_roles ur
                                         where ur.user_id = (event ->> 'user_id')::uuid)),
                              'null'::jsonb))
$$;

-- Who may call what in `access`. Postgres lets everyone execute a new function, so the revoke
-- comes after the last function is created and names `public`.
revoke execute on all functions in schema access from public, anon, authenticated, service_role;
grant usage on schema access to authenticated, supabase_auth_admin;
grant execute on function access.my_role() to authenticated;
grant execute on function access.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant select on access.user_roles to supabase_auth_admin;
create policy user_roles_read_by_auth on access.user_roles
    for select to supabase_auth_admin using (true);

-- 5. What server code and the screens call. These functions are `security definer` and sit
--    in `public`, where the Data API can reach them. They are safe only through the revokes
--    and grants below each one and the check inside it. Never loosen either.

-- The caller's own access: their user id and role. It reads the table, so it is current. A
-- person who is not signed in, or who holds no role, is refused with a reason.
--      const { data, error } = await supabase.rpc('my_access')   // { user_id, role }
create function public.my_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
    v_uid  uuid := (select auth.uid());
    v_role text;
begin
    if v_uid is null then
        raise exception 'sign in first' using errcode = '42501';
    end if;
    select ur.role into v_role from access.user_roles ur where ur.user_id = v_uid;
    if v_role is null then
        raise exception 'no role yet: ask the owner to grant one' using errcode = '42501';
    end if;
    return jsonb_build_object('user_id', v_uid, 'role', v_role);
end
$$;

revoke execute on function public.my_access() from public, anon, service_role;
grant execute on function public.my_access() to authenticated;

-- Everyone who holds a role, for the owner's people screen. Refuses anyone but an owner.
--      const { data, error } = await supabase.rpc('list_people')
create function public.list_people()
returns table (user_id uuid, email text, role text, granted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
    if (select ur.role from access.user_roles ur where ur.user_id = (select auth.uid()))
       is distinct from 'owner' then
        raise exception 'only an owner may list people' using errcode = '42501';
    end if;
    return query
        select ur.user_id, u.email::text, ur.role, ur.granted_at
        from access.user_roles ur
        join auth.users u on u.id = ur.user_id
        order by u.email;
end
$$;

revoke execute on function public.list_people() from public, anon, service_role;
grant execute on function public.list_people() to authenticated;

-- 6. Granting. This function is the only way a role changes, and only the secret key may call
--    it: from a seed or invite script, or from a Server Action that has first checked that the
--    caller is an owner.
--      await service.rpc('set_user_role', { p_user_id: id, p_role: 'reviewer', p_granted_by: me })
--    A null role removes the person's access. A change that would leave the project with no
--    owner is refused.
create function public.set_user_role(p_user_id uuid, p_role text, p_granted_by uuid default null)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
    if p_role is distinct from 'owner'
       and exists (select 1 from access.user_roles where user_id = p_user_id and role = 'owner')
       and (select count(*) from access.user_roles where role = 'owner') = 1 then
        raise exception 'this is the only owner: grant another owner first'
            using errcode = '22023';
    end if;
    if p_role is null then
        delete from access.user_roles where user_id = p_user_id;
        return;
    end if;
    insert into access.user_roles (user_id, role, granted_by)
    values (p_user_id, p_role, p_granted_by)
    on conflict (user_id) do update
        set role = excluded.role, granted_at = now(), granted_by = excluded.granted_by;
end
$$;

revoke execute on function public.set_user_role(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.set_user_role(uuid, text, uuid) to service_role;

-- The first owner is granted by hand, once, in the SQL editor (the `postgres` login):
--   select public.set_user_role('<uid from Authentication, Users>', 'owner');
