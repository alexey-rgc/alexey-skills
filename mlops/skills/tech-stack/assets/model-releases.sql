-- Production migration. Only the specifically enrolled production worker can switch a bundle.
create schema if not exists model_release;
revoke all on schema model_release from public, anon, authenticated, service_role;
create table model_release.operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table model_release.bundles (
  scope text not null, bundle_id text not null unique, manifest_sha256 text not null
    check (manifest_sha256 ~ '^[a-f0-9]{64}$'), primary key (scope, bundle_id)
);
create table model_release.active (
  scope text primary key, bundle_id text not null,
  foreign key (scope, bundle_id) references model_release.bundles(scope, bundle_id)
);
create function public.activate_verified_bundle(p_scope text, p_bundle text, p_manifest_sha256 text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from model_release.operators where user_id = auth.uid()) then
    raise insufficient_privilege;
  end if;
  insert into model_release.bundles values (p_scope, p_bundle, p_manifest_sha256)
    on conflict (scope, bundle_id) do nothing;
  if not exists (select from model_release.bundles where scope = p_scope and bundle_id = p_bundle
                 and manifest_sha256 = p_manifest_sha256) then
    raise exception 'bundle id already names a different manifest';
  end if;
  insert into model_release.active values (p_scope, p_bundle)
    on conflict (scope) do update set bundle_id = excluded.bundle_id;
end $$;
create function public.withdraw_bundle(p_scope text, p_restore text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from model_release.operators where user_id = auth.uid()) then
    raise insufficient_privilege;
  end if;
  update model_release.active set bundle_id = p_restore where scope = p_scope;
  if not found then raise exception 'unknown scope'; end if;
end $$;
revoke all on all tables in schema model_release from public, anon, authenticated, service_role;
revoke all on function public.activate_verified_bundle(text,text,text),
  public.withdraw_bundle(text,text) from public, anon, service_role;
grant execute on function public.activate_verified_bundle(text,text,text),
  public.withdraw_bundle(text,text) to authenticated;

create table model_release.readers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
revoke all on model_release.readers from public, anon, authenticated, service_role;
create function public.active_model_bundles() returns table(scope text, bundle_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select from model_release.readers where user_id = auth.uid()) then
    raise insufficient_privilege;
  end if;
  return query select a.scope,a.bundle_id from model_release.active a order by a.scope;
end $$;
revoke all on function public.active_model_bundles() from public, anon, service_role;
grant execute on function public.active_model_bundles() to authenticated;
