-- What a meal or a recipe put on the shopping list, so that it can take exactly that off again: [{ item, qty, made }].
alter table meals add column list jsonb not null default '[]';
alter table recipes add column list jsonb not null default '[]';
