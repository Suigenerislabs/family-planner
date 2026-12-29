-- The method and the number of servings get their own place. Until now the method stood in the note, together with the link.
alter table recipes add column steps text not null default '' check (char_length(steps) <= 8000);
alter table recipes add column serves smallint check (serves between 1 and 100);
update recipes set steps = left(btrim(regexp_replace(note, 'https?://\S+', '', 'g'), E' \n\r\t'), 8000), note = coalesce(substring(note from 'https?://\S+'), '') where note <> '';
