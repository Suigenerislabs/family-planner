-- A race to train for, and the sessions that lead to it.
create table goals (
  id uuid primary key,
  who text not null default '' check (char_length(who) <= 40),
  name text not null check (char_length(name) between 1 and 120),
  day date not null,
  km numeric(5,1) not null default 0 check (km between 0 and 400),
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default now()
);
create table sessions (
  id uuid primary key,
  goal uuid,                                        -- empty for a session outside any plan
  who text not null default '' check (char_length(who) <= 40),
  day date not null,
  at time,
  kind text not null check (kind in ('easy', 'steady', 'long', 'strength', 'cross', 'walk', 'race')),
  km numeric(5,1) not null default 0 check (km between 0 and 400),
  mins int not null default 0 check (mins between 0 and 1440),
  note text not null default '' check (char_length(note) <= 500),
  done_on date,
  felt smallint check (felt between 1 and 5),       -- 1 easy, 5 too hard
  said text not null default '' check (char_length(said) <= 500),
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default now()
);
create index sessions_by_day on sessions (day) where gone_at is null;
