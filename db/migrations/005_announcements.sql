-- Class announcements: the teacher posts to a class, students read them.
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
