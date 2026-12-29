-- Where an event is. Empty means nobody said.
alter table events add column place text not null default '' check (char_length(place) <= 200);
