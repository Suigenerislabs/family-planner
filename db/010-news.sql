-- What someone put on the shopping list or the calendar, until the others have been told.
create table news (
  id uuid primary key,
  kind text not null check (kind in ('item', 'event', 'todo')),
  who text not null,
  user_id text not null default '',
  at timestamptz not null default clock_timestamp(),
  told timestamptz
);
create index news_untold on news (who) where told is null;
