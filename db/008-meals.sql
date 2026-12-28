-- The meals a family makes, and which one is for which day.
create table recipes (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  lines text not null default '' check (char_length(lines) <= 4000),   -- ingredients, one on each line
  note text not null default '' check (char_length(note) <= 4000),     -- how to make it, or a link
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create table meals (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  day date not null,
  slot text not null default 'dinner' check (slot in ('breakfast', 'lunch', 'dinner')),
  recipe uuid,
  who text not null default '' check (char_length(who) <= 40),
  shopped boolean not null default false,                               -- its ingredients went on the list
  added_by text not null default '',
  gone_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index meals_by_day on meals (day) where gone_at is null;

alter table jars add column due date;
alter table jars add column kind text not null default 'other' check (kind in ('trip', 'home', 'car', 'child', 'rainy', 'other'));
