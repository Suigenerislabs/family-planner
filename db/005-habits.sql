-- Habits, one mark for each day one was kept, and savings jars with what went in and out.
create table habits (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  who text not null default '' check (char_length(who) <= 40),   -- empty means kept together
  day date not null,                                              -- the first day
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create table marks (
  id uuid primary key,
  habit uuid not null,
  day date not null,                                -- two phones may both mark a day; it counts once
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index marks_by_day on marks (day) where gone_at is null;

create table jars (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  goal int not null check (goal between 1 and 100000000),          -- whole rand
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create table puts (
  id uuid primary key,
  jar uuid not null,
  amount int not null check (amount <> 0 and amount between -100000000 and 100000000),   -- below zero when money is taken out
  day date not null,
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index puts_by_jar on puts (jar) where gone_at is null;
