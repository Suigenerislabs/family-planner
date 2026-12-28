-- To-dos and habits can belong to one person. Empty means the whole family sees it. Otherwise it is that person's account,
-- or '?' and their first name where the account was not known yet. Only the server reads this column.
alter table todos add column owner text not null default '';
alter table habits add column owner text not null default '';
update habits set owner = '?' || lower(who) where who <> '' and lower(who) = lower(added_by);   -- habits people made for themselves become their own
alter table todos add column must boolean not null default false;   -- stays today, however little energy there is
