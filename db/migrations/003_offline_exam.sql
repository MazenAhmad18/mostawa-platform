-- Offline exam mode: an attempt can be opened on a device, taken with no connection,
-- and synced later. The server keeps the deadline and the answer key; the device only
-- ever holds a copy for display.

alter table attempts add column if not exists mode text not null default 'online';
alter table attempts add column if not exists device_id text;
alter table attempts add column if not exists deadline_at timestamptz;
alter table attempts add column if not exists offline_token text;
alter table attempts add column if not exists late boolean not null default false;

create unique index if not exists attempts_offline_token on attempts (offline_token) where offline_token is not null;
-- One device cannot hold the same quiz open twice, and the same student cannot hold it open
-- on two devices (the second download is refused in rules.ts, this index is the backstop).
create unique index if not exists attempts_device_open on attempts (student_id, quiz_id, device_id)
  where status = 'in_progress' and device_id is not null;
