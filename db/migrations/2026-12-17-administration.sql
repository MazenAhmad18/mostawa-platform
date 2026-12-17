-- مستوى · Administration role and the year field the performance dashboard groups by.
-- Safe to run once on the live database; every step is idempotent.
-- NOT applied to production yet: the dashboard code ships first, this runs at release time.

-- 1. A fourth role, «الإدارة»: read-only performance access. Account management stays with
--    the single مسؤول النظام account, whose uniqueness index is untouched.
alter table users drop constraint if exists users_role_check;
alter table users add constraint users_role_check
  check (role in ('student', 'teacher', 'admin', 'staff'));

-- 2. The year each student belongs to (1..4). Null means "not set yet": the dashboard lists
--    those students separately instead of guessing from the university number.
alter table users add column if not exists academic_year integer;
alter table users drop constraint if exists users_academic_year_check;
alter table users add constraint users_academic_year_check
  check (academic_year is null or academic_year between 1 and 4);

-- 3. The year a course is taught in, so a course can be listed under a year without
--    inferring it from its students.
alter table courses add column if not exists academic_year integer;
alter table courses drop constraint if exists courses_academic_year_check;
alter table courses add constraint courses_academic_year_check
  check (academic_year is null or academic_year between 1 and 4);
