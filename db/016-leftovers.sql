-- Yesterday's dinner, eaten again: nothing to buy for it.
alter table meals add column leftover boolean not null default false;
