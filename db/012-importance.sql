-- How important a to-do is: 1 important, 0 normal, -1 can wait. It takes over from `must`.
alter table todos add column prio smallint not null default 0 check (prio between -1 and 1);
update todos set prio = 1 where must;
