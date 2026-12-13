-- A teacher can set each exam's timing: how long it lasts and the window in which it can be
-- started. Null means no window (open whenever the unit order allows).
alter table quizzes add column if not exists opens_at timestamptz;
alter table quizzes add column if not exists closes_at timestamptz;
