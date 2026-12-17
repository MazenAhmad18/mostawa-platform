-- مستوى · Mostawa — relational schema (Postgres 14+ / Supabase compatible)
-- Every rule the product enforces lives in the data model as well as in lib/rules.ts:
-- one open attempt per student per quiz, one correct option per question, unique attempt numbers.

create table if not exists users (
  id            text primary key,
  name          text not null,
  email         text not null,
  password_hash text not null,
  role          text not null check (role in ('student', 'teacher', 'admin', 'staff')),
  student_no    text,
  academic_year integer check (academic_year between 1 and 4),
  group_name    text,
  title         text,
  department    text,
  phone         text,
  status        text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'inactive')),
  photo         text,
  must_change_password boolean not null default false,
  created_at    timestamptz not null default now()
);
create unique index if not exists users_email_unique on users (lower(email));
create unique index if not exists users_student_no_unique on users (student_no) where student_no is not null;
-- Exactly one system administrator («مسؤول النظام»), and it is not a teacher or a student.
create unique index if not exists users_one_admin on users (role) where role = 'admin';

create table if not exists sessions (
  token_hash text primary key,
  user_id    text not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text
);
create index if not exists sessions_user_idx on sessions (user_id);

create table if not exists courses (
  id         text primary key,
  name       text not null,
  code       text not null,
  teacher_id text not null references users(id) on delete restrict,
  term       text not null,
  academic_year integer check (academic_year between 1 and 4)
);

create table if not exists lessons (
  id           text primary key,
  course_id    text not null references courses(id) on delete cascade,
  order_no     integer not null,
  title        text not null,
  duration_min integer not null check (duration_min > 0),
  unique (course_id, order_no)
);

create table if not exists enrollments (
  id            text primary key,
  student_id    text not null references users(id) on delete cascade,
  course_id     text not null references courses(id) on delete cascade,
  status        text not null check (status in ('pending', 'approved', 'rejected')),
  requested_at  timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    text,
  decision_note text,
  unique (student_id, course_id)
);
create index if not exists enrollments_status_idx on enrollments (course_id, status);

create table if not exists quizzes (
  id             text primary key,
  course_id      text not null references courses(id) on delete cascade,
  order_no       integer not null check (order_no > 0),
  title          text not null,
  pass_score     integer not null check (pass_score between 1 and 100),
  time_limit_min integer not null check (time_limit_min between 1 and 180),
  max_attempts   integer not null check (max_attempts between 1 and 20),
  published      boolean not null default false,
  open_to_all    boolean not null default false,
  opens_at       timestamptz,
  closes_at      timestamptz,
  created_at     timestamptz not null default now(),
  unique (course_id, order_no)
);

create table if not exists quiz_lessons (
  quiz_id   text not null references quizzes(id) on delete cascade,
  lesson_id text not null references lessons(id) on delete cascade,
  primary key (quiz_id, lesson_id)
);

create table if not exists questions (
  id          text primary key,
  quiz_id     text not null references quizzes(id) on delete cascade,
  position    integer not null,
  lesson_id   text references lessons(id) on delete set null,
  topic       text not null,
  text        text not null,
  explanation text not null default '',
  unique (quiz_id, position)
);

create table if not exists options (
  id          text primary key,
  question_id text not null references questions(id) on delete cascade,
  position    integer not null,
  text        text not null,
  is_correct  boolean not null default false,
  unique (question_id, position)
);
-- A question can never carry two correct options.
create unique index if not exists options_one_correct on options (question_id) where is_correct;

create table if not exists attempts (
  id           text primary key,
  student_id   text not null references users(id) on delete cascade,
  quiz_id      text not null references quizzes(id) on delete cascade,
  attempt_no   integer not null check (attempt_no > 0),
  started_at   timestamptz not null default now(),
  submitted_at timestamptz,
  score        integer check (score between 0 and 100),
  passed       boolean,
  status       text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  duration_sec integer not null default 0,
  auto_submitted boolean not null default false,
  mode         text not null default 'online',
  device_id    text,
  deadline_at  timestamptz,
  offline_token text,
  late         boolean not null default false,
  snapshot     jsonb,
  unique (student_id, quiz_id, attempt_no)
);
-- One open attempt at a time per student and quiz: a double click cannot start two.
create unique index if not exists attempts_one_open on attempts (student_id, quiz_id) where status = 'in_progress';

-- An answer is immutable evidence: it carries its own copy of the question it answered,
-- so editing or deleting a quiz can never erase or rewrite what a student actually chose.
-- question_id and option_id are plain identifiers on purpose: no foreign key to questions or
-- options, because those rows are replaced whenever a teacher saves a quiz.
create table if not exists attempt_answers (
  attempt_id        text not null references attempts(id) on delete cascade,
  question_id       text not null,
  option_id         text,
  correct           boolean not null default false,
  answered_at       timestamptz not null default now(),
  position          integer,
  topic             text,
  lesson_id         text,
  question_text     text,
  explanation       text,
  options           jsonb,
  correct_option_id text,
  chosen_text       text,
  correct_text      text,
  primary key (attempt_id, question_id)
);

create table if not exists attempt_overrides (
  student_id   text not null references users(id) on delete cascade,
  quiz_id      text not null references quizzes(id) on delete cascade,
  max_attempts integer not null check (max_attempts between 1 and 20),
  updated_at   timestamptz not null default now(),
  primary key (student_id, quiz_id)
);

create table if not exists audit_log (
  id         text primary key,
  actor_id   text,
  action     text not null,
  detail     jsonb,
  created_at timestamptz not null default now()
);

create table if not exists announcements (
  id         text primary key,
  course_id  text not null references courses(id) on delete cascade,
  author_id  text not null references users(id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);

create index if not exists announcements_course_created
  on announcements (course_id, created_at desc);

create table if not exists announcement_reads (
  announcement_id text not null references announcements(id) on delete cascade,
  user_id         text not null references users(id) on delete cascade,
  read_at         timestamptz not null default now(),
  primary key (announcement_id, user_id)
);
