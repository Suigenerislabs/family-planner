-- Reminders, and what has been put on a watch.
alter table events add column remind int check (remind between 0 and 10080);   -- minutes before; empty means none
update events set remind = 30 where at is not null and rep <> 'day';
alter table sessions add column ran numeric(5,1);                             -- kilometres the watch recorded; only the server writes it

create table app_keys (name text primary key, value text not null);            -- made by the app itself, such as the notification keys
create table phones (
  endpoint text primary key,
  user_id text not null,
  name text not null,
  lang text not null default 'en',
  keys jsonb not null,
  added_at timestamptz not null default now()
);
create table sent (key text primary key, at timestamptz not null default now());   -- each reminder goes out once, however often it is delivered
create table watch_sent (session uuid primary key, who text not null, day date not null, hash text not null);
create table watch_state (who text primary key, checked_at timestamptz, error text not null default '');
