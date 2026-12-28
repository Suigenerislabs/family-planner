-- The family's own picture. It lives here and never in the repo, and only the family can open it.
create table pictures (name text primary key, data bytea not null, at timestamptz not null default clock_timestamp());
