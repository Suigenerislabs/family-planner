-- The calendar and the to-dos. Days and times are plain local ones: the family lives in one time zone.
create table events (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  day date not null,
  at time,                                          -- empty means all day
  mins int not null default 60 check (mins between 5 and 1440),
  who text not null default '' check (char_length(who) <= 40),
  rep text not null default '' check (rep in ('', 'day', 'week', 'month', 'year')),
  until date,                                       -- last day of a repeat
  skip text[] not null default '{}',                -- single days taken out of a repeat
  note text not null default '' check (char_length(note) <= 500),
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default now()
);
create index events_by_day on events (day) where gone_at is null;

create table todos (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  day date,
  who text not null default '' check (char_length(who) <= 40),
  done_on date,
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default now()
);
create index todos_open on todos (created_at) where gone_at is null;
