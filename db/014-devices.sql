-- Reminders used to be sent by whichever old version had queued them, with that version's rules. Those versions look for `phones`
-- and now find nothing to send to. From here on the queue follows the version that is live (`lib/queue.ts`).
alter table phones rename to devices;
