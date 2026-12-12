-- A teacher can reset a student's password to a temporary one. The password itself is never
-- readable: it is generated on the server, stored as a hash, and shown once to the teacher.
-- The flag makes the student choose a new one before they can use the app again.
alter table users add column if not exists must_change_password boolean not null default false;
