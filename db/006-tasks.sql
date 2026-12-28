-- To-dos get a time, a reminder and a repeat, like events.
alter table todos add column at time;
alter table todos add column remind int check (remind between 0 and 10080);   -- minutes before; empty means none
alter table todos add column rep text not null default '' check (rep in ('', 'day', 'week', 'month', 'year'));
