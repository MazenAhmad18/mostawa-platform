-- Attempt answers must survive quiz edits.
-- Before this migration attempt_answers.question_id referenced questions(id) ON DELETE CASCADE and
-- option_id referenced options(id) ON DELETE SET NULL, so saving a quiz (which replaces its question
-- rows) silently deleted every recorded answer for that quiz, and with it the student's review screen
-- and the per-question analytics. An answer now carries its own snapshot instead.

alter table attempt_answers drop constraint if exists attempt_answers_question_id_fkey;
alter table attempt_answers drop constraint if exists attempt_answers_option_id_fkey;

alter table attempt_answers
  add column if not exists position          integer,
  add column if not exists topic             text,
  add column if not exists lesson_id         text,
  add column if not exists question_text     text,
  add column if not exists explanation       text,
  add column if not exists options           jsonb,
  add column if not exists correct_option_id text,
  add column if not exists chosen_text       text,
  add column if not exists correct_text      text;

-- Backfill from whatever the question rows still say, for answers recorded before this migration.
update attempt_answers aa
   set position          = q.position,
       topic             = q.topic,
       lesson_id         = q.lesson_id,
       question_text     = q.text,
       explanation       = q.explanation,
       options           = (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.position)
                              from options o where o.question_id = q.id),
       correct_option_id = (select o.id from options o where o.question_id = q.id and o.is_correct limit 1),
       chosen_text       = (select o.text from options o where o.id = aa.option_id),
       correct_text      = (select o.text from options o where o.question_id = q.id and o.is_correct limit 1)
  from questions q
 where q.id = aa.question_id
   and aa.question_text is null;
