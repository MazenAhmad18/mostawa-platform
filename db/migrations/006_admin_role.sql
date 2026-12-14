-- مستوى · Mostawa — the system administrator role («مسؤول النظام»).
--
-- One admin account owns the accounts: it creates teacher accounts and student accounts, and
-- the teacher no longer adds or removes anybody. The admin has no part in quizzes or grades.
-- The app applies the same statements on its own the first time an admin action runs
-- (ensureAdminSchema in lib/rules.ts), so a deployment needs no manual SQL step.

do $$
declare c record;
begin
    for c in
        select conname from pg_constraint
         where conrelid = 'users'::regclass and contype = 'c'
           and pg_get_constraintdef(oid) ilike '%role%'
    loop
        execute format('alter table users drop constraint %I', c.conname);
    end loop;
exception when others then null;
end $$;

do $$ begin
    alter table users add constraint users_role_check check (role in ('student', 'teacher', 'admin'));
exception when duplicate_object then null;
end $$;

-- Exactly one admin account, ever.
create unique index if not exists users_one_admin on users (role) where role = 'admin';

-- An account the admin switches off: it cannot sign in, and a student drops out of the class list.
do $$ begin
    alter table users drop constraint if exists users_status_check;
    alter table users add constraint users_status_check check (status in ('pending', 'active', 'rejected', 'inactive'));
exception when duplicate_object then null;
end $$;
