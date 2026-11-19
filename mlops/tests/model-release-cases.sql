-- Synthetic principals and object keys in the throwaway database.
insert into auth.users(id) select ('00000000-0000-4000-8000-00000000000'||i)::uuid from generate_series(1,5) i;
insert into storage.buckets(id,name) values ('exchange','exchange');
insert into exchange_access.grants values
 ('00000000-0000-4000-8000-000000000001','experiment','snapshots/a','experiments/abc/',now()+interval '1 hour'),
 ('00000000-0000-4000-8000-000000000002','build-publisher',null,null,null),
 ('00000000-0000-4000-8000-000000000003','snapshot-exporter',null,null,null),
 ('00000000-0000-4000-8000-000000000004','bundle-reader',null,null,null);
insert into model_release.operators values ('00000000-0000-4000-8000-000000000005');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000003"}';
insert into storage.objects(bucket_id,name) values ('exchange','snapshots/a'),('exchange','snapshots/b');
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002"}';
insert into storage.objects(bucket_id,name) values ('exchange','candidates/model-1');
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001"}';
insert into storage.objects(bucket_id,name) values ('exchange','experiments/abc/result');
do $$ begin
  if (select count(*) from storage.objects) <> 2 or not exists(select from storage.objects where name='snapshots/a')
     then raise exception 'experiment visible objects incorrect'; end if;
  begin
    insert into storage.objects(bucket_id,name) values ('exchange','candidates/invalid');
    raise exception 'experiment published';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects(bucket_id,name) values ('exchange','experiments/other/result');
    raise exception 'experiment wrote outside its prefix';
  exception when insufficient_privilege then null; end;
  begin
    perform public.activate_verified_bundle('scope','unapproved',repeat('a',64));
    raise exception 'experiment activated';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000004"}';
do $$ begin
  if (select count(*) from storage.objects) <> 1 or not exists(select from storage.objects where name='candidates/model-1')
     then raise exception 'importer visible objects incorrect'; end if;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000005"}';
select public.activate_verified_bundle('scope','model-1',repeat('a',64));
select public.activate_verified_bundle('scope','model-2',repeat('b',64));
select public.withdraw_bundle('scope','model-1');
reset role;
update exchange_access.grants set expires_at=now()-interval '1 minute' where job='experiment';
do $$ begin
  if (select bundle_id from model_release.active where scope='scope') <> 'model-1'
     then raise exception 'withdrawal failed'; end if;
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001"}';
do $$ begin
  if exists(select from storage.objects) then raise exception 'expired run retained access'; end if;
end $$;
reset role;
insert into model_release.readers values ('00000000-0000-4000-8000-000000000004');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000004"}';
do $$ begin
  if (select bundle_id from public.active_model_bundles() where scope='scope') is distinct from 'model-1'
    then raise exception 'serving worker did not read the restored bundle'; end if;
  begin
    perform public.withdraw_bundle('scope','model-2');
    raise exception 'reader changed the model';
  exception when insufficient_privilege then null; end;
end $$;
