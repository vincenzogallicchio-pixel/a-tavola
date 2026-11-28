-- Da incollare in Supabase: SQL Editor > New query > Run.
-- Crea le tabelle dell'app e permette di leggerle e scriverle solo a chi ha fatto il login.

create table if not exists meals (
  id text primary key,
  person text not null,
  day date not null,
  meal text not null,
  status text not null,
  note text default '',
  updated_at timestamptz default now()
);

create table if not exists water (
  id text primary key,
  person text not null,
  day date not null,
  glasses int not null default 0,
  updated_at timestamptz default now()
);

create table if not exists shopping (
  id text primary key,
  name text not null,
  cat text not null,
  checked boolean not null default false,
  custom boolean not null default false,
  pos int default 0,
  updated_at timestamptz default now()
);

alter table meals enable row level security;
alter table water enable row level security;
alter table shopping enable row level security;

drop policy if exists "famiglia meals" on meals;
create policy "famiglia meals" on meals for all to authenticated using (true) with check (true);
drop policy if exists "famiglia water" on water;
create policy "famiglia water" on water for all to authenticated using (true) with check (true);
drop policy if exists "famiglia shopping" on shopping;
create policy "famiglia shopping" on shopping for all to authenticated using (true) with check (true);

grant select, insert, update, delete on meals, water, shopping to authenticated;

-- Aggiornamento: tipo di evento separato dalla nota, e peso.
alter table meals add column if not exists event text default '';

create table if not exists weights (
  id text primary key,
  person text not null,
  day date not null,
  kg numeric(5,1) not null,
  updated_at timestamptz default now()
);
alter table weights enable row level security;
drop policy if exists "famiglia weights" on weights;
create policy "famiglia weights" on weights for all to authenticated using (true) with check (true);
grant select, insert, update, delete on weights to authenticated;
