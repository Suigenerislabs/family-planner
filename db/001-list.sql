-- One family, one shopping list. The app makes the ids, so the same change can safely arrive twice.
create table items (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  qty text not null default '' check (char_length(qty) <= 40),
  cat text not null default 'other' check (char_length(cat) <= 20),
  added_by text not null default '',
  done_at timestamptz,
  gone_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index items_on_list on items (created_at) where gone_at is null;

-- Goes up by one with every change, so a phone can cheaply ask "anything new?"
create table list_version (only_row boolean primary key default true check (only_row), v bigint not null default 0);
insert into list_version default values;
