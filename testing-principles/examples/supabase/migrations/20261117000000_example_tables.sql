-- The three tables the example tests use. Row-level security is on and no policy is granted,
-- so only the secret key reads or writes them: a visitor gets nothing.
create table products (
    run_id text not null,
    product_id text not null,
    name text not null,
    price_pence integer,
    primary key (run_id, product_id)
);
create table scores (
    run_id text not null,
    product_id text not null,
    score double precision not null,
    primary key (run_id, product_id)
);
create table split_assignments (
    name text primary key,
    side text not null check (side in ('train', 'test'))
);
alter table products enable row level security;
alter table scores enable row level security;
alter table split_assignments enable row level security;
