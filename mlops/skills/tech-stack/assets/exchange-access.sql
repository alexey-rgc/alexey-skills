-- Apply in the dedicated exchange project. Use a private bucket named exchange.
-- Provision authenticated workload identities via Auth. A trusted administrator enrolls
-- them here. An experiment identity is unique to its run and its grant expires.
create schema if not exists exchange_access;
revoke all on schema exchange_access from public, anon, authenticated, service_role;
create table exchange_access.grants (
  user_id uuid primary key references auth.users(id) on delete cascade,
  job text not null check (job in ('snapshot-exporter','build-publisher','bundle-reader','experiment')),
  snapshot_path text, result_prefix text, expires_at timestamptz,
  check (job <> 'experiment' or (snapshot_path is not null and snapshot_path like 'snapshots/%'
         and result_prefix is not null and result_prefix ~ '^experiments/[a-zA-Z0-9_-]+/$'
         and expires_at is not null))
);
create unique index one_identity_per_experiment on exchange_access.grants(result_prefix)
  where job = 'experiment';
revoke all on exchange_access.grants from public, anon, authenticated, service_role;
create function exchange_access.allowed(object_path text, writing boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from exchange_access.grants g
    where g.user_id = auth.uid() and (g.expires_at is null or g.expires_at > now())
    and case g.job
      when 'snapshot-exporter' then writing and starts_with(object_path,'snapshots/')
      when 'build-publisher' then (writing and starts_with(object_path,'candidates/'))
        or (not writing and starts_with(object_path,'snapshots/'))
      when 'bundle-reader' then not writing and starts_with(object_path,'candidates/')
      when 'experiment' then (not writing and object_path = g.snapshot_path)
        or starts_with(object_path,g.result_prefix)
    end
  )
$$;
revoke all on function exchange_access.allowed(text,boolean) from public, anon, service_role;
grant usage on schema exchange_access to authenticated;
grant execute on function exchange_access.allowed(text,boolean) to authenticated;
create policy exchange_read on storage.objects for select to authenticated
  using (bucket_id = 'exchange' and exchange_access.allowed(name,false));
create policy exchange_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'exchange' and exchange_access.allowed(name,true));
-- Use new object names for outputs. No UPDATE, DELETE or overwrite policy.
