import crypto from 'node:crypto';
import fs from 'node:fs';
import { exec, query, closeDb, usesPostgres } from './db.mjs';
import { course, lessons, quizzes, questions, users, enrollments, attempts } from './seed-data.mjs';

const DEMO_PASSWORD = 'mostawa2026';

/**
 * This seeder TRUNCATES every table before it writes demo rows. It must never point at production
 * or at any shared database, so it fails closed:
 *   - it refuses to touch a remote database unless SEED_ALLOW=preview is set explicitly;
 *   - it refuses unless PREVIEW_DB_HOST names the exact host it is about to connect to;
 *   - it refuses to truncate a database that already holds accounts which are not the demo ones,
 *     unless that database carries the sentinel row a previous preview seed wrote.
 * Local embedded PGlite (no DATABASE_URL) is untouched by all of this.
 */
function assertSafeTarget() {
    const url = process.env.DATABASE_URL;
    if (!url) return;                                   // embedded PGlite: local file, nothing shared
    if (process.env.SEED_ALLOW !== 'preview') {
        console.error('REFUSED: refusing to seed a remote database without SEED_ALLOW=preview.');
        console.error('This script truncates every table. Set SEED_ALLOW=preview only for a throwaway preview database.');
        process.exit(1);
    }
    let host;
    try { host = new URL(url).hostname; } catch { console.error('REFUSED: DATABASE_URL is not a valid URL.'); process.exit(1); }
    const expected = (process.env.PREVIEW_DB_HOST || '').trim();
    if (!expected) {
        console.error('REFUSED: PREVIEW_DB_HOST is required so the target is named explicitly, not assumed.');
        process.exit(1);
    }
    if (host !== expected) {
        console.error(`REFUSED: DATABASE_URL points at "${host}" but PREVIEW_DB_HOST says "${expected}".`);
        process.exit(1);
    }
    console.log(`seed target accepted: ${host} (explicitly named preview host)`);
}

assertSafeTarget();

function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const key = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
}

await exec(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

// A remote database is only truncatable when it is empty of accounts or already marked as a
// preview database by a previous run. Anything else stops here, before a single row is deleted.
if (usesPostgres()) {
    await exec(`create table if not exists preview_sentinel (id text primary key, created_at timestamptz not null default now())`);
    const existing = await query('select email from users');
    const sentinel = await query('select id from preview_sentinel limit 1');
    const foreign = existing.rows.filter((row) => !String(row.email || '').endsWith('@example.test'));
    if (!sentinel.rows.length && foreign.length) {
        console.error(`REFUSED: this database already holds ${foreign.length} non-demo account(s), so it is not a preview target.`);
        console.error('Nothing was deleted. Point DATABASE_URL at a throwaway database instead.');
        process.exit(1);
    }
}
await exec(`
  truncate table attempt_answers, attempts, attempt_overrides, options, questions, quiz_lessons,
                quizzes, enrollments, lessons, courses, sessions, audit_log, users restart identity cascade;
`);

const hash = hashPassword(DEMO_PASSWORD);
// Demo data only (local PGlite). Each seeded student is spread across the four years so the
// administration dashboard has something to group by; real accounts get their year from the
// admin panel or the release migration.
const studentIds = users.filter((user) => user.role === 'student').map((user) => user.id);
const yearOf = new Map(studentIds.map((id, index) => [id, (index % 4) + 1]));
// Demo fixtures carry visibly fictional identities: a real-looking name and university number in a
// screenshot can be mistaken for a real student, so the seed uses «عرض» labels and example.test mail.
let studentSeq = 0;
const identity = (user) => {
    if (user.role === 'teacher') return { name: 'أ. معلم عرض', email: 'teacher@example.test', studentNo: null };
    studentSeq += 1;
    const n = String(studentSeq).padStart(2, '0');
    const arabic = String(studentSeq).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    return { name: `طالب عرض ${arabic}`, email: `student${n}@example.test`, studentNo: `9000${n}` };
};
for (const user of users) {
    const shown = identity(user);
    user.name = shown.name; user.email = shown.email; user.studentNo = shown.studentNo;
    await query(
        `insert into users (id, name, email, password_hash, role, student_no, academic_year, group_name, title, department, phone, status, photo, created_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [user.id, user.name, user.email.toLowerCase(), hash, user.role, user.studentNo ?? null,
         user.role === 'student' ? yearOf.get(user.id) ?? null : null, user.group ?? null,
         user.title ?? null, user.department ?? null, user.phone ?? null, user.status, user.photo ?? null, user.createdAt]
    );
}
// A local demonstration administration account: seeded here only, never on production.
await query(
    `insert into users (id, name, email, password_hash, role, status, title, created_at)
     values ($1,$2,$3,$4,'staff','active',$5,$6)`,
    ['u-staff-demo', 'إدارة عرض', 'staff@example.test', hash, 'إدارة', new Date().toISOString()]
);
await query('insert into courses (id, name, code, teacher_id, term, academic_year) values ($1,$2,$3,$4,$5,$6)',
    [course.id, course.name, course.code, course.teacherId, course.term, 2]);
for (const lesson of lessons) {
    await query('insert into lessons (id, course_id, order_no, title, duration_min) values ($1,$2,$3,$4,$5)',
        [lesson.id, lesson.courseId, lesson.orderNo, lesson.title, lesson.durationMin]);
}
for (const enrollment of enrollments) {
    await query(`insert into enrollments (id, student_id, course_id, status, requested_at, decided_at, decided_by, decision_note)
                 values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [enrollment.id, enrollment.studentId, enrollment.courseId, enrollment.status, enrollment.requestedAt,
         enrollment.decidedAt ?? null, enrollment.decidedBy ?? null, enrollment.decisionNote ?? null]);
}
for (const quiz of quizzes) {
    await query(`insert into quizzes (id, course_id, order_no, title, pass_score, time_limit_min, max_attempts, published, open_to_all)
                 values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [quiz.id, quiz.courseId, quiz.orderNo, quiz.title, quiz.passScore, quiz.timeLimitMin, quiz.maxAttempts, quiz.published, quiz.openToAll]);
    for (const lessonId of quiz.lessonIds) {
        await query('insert into quiz_lessons (quiz_id, lesson_id) values ($1,$2)', [quiz.id, lessonId]);
    }
}
for (const question of questions) {
    const quiz = quizzes.find((item) => item.id === question.quizId);
    const position = questions.filter((item) => item.quizId === question.quizId).indexOf(question) + 1;
    await query('insert into questions (id, quiz_id, position, lesson_id, topic, text, explanation) values ($1,$2,$3,$4,$5,$6,$7)',
        [question.id, question.quizId, position, question.lessonId, question.topic, question.text, question.explanation]);
    for (const [index, option] of question.options.entries()) {
        await query('insert into options (id, question_id, position, text, is_correct) values ($1,$2,$3,$4,$5)',
            [option.id, question.id, index + 1, option.text, option.id === question.correctOptionId]);
    }
    void quiz;
}
for (const attempt of attempts) {
    await query(`insert into attempts (id, student_id, quiz_id, attempt_no, started_at, submitted_at, score, passed, status, duration_sec)
                 values ($1,$2,$3,$4,$5,$6,$7,$8,'submitted',$9)`,
        [attempt.id, attempt.studentId, attempt.quizId, attempt.attemptNo, attempt.startedAt, attempt.submittedAt,
         attempt.score, attempt.passed, attempt.durationSec]);
    for (const answer of attempt.answers) {
        await query('insert into attempt_answers (attempt_id, question_id, option_id, correct, answered_at) values ($1,$2,$3,$4,$5)',
            [attempt.id, answer.questionId, answer.optionId, answer.correct, attempt.submittedAt]);
    }
}
// Answers are stored as self-contained snapshots, exactly as the app records them at runtime.
await exec(`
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
   where q.id = aa.question_id;
`);

const counts = await query(`select
    (select count(*) from users) as users,
    (select count(*) from quizzes) as quizzes,
    (select count(*) from questions) as questions,
    (select count(*) from attempts) as attempts`);
console.log('seeded', counts.rows[0], 'into', usesPostgres() ? 'DATABASE_URL' : 'embedded PGlite');
if (usesPostgres()) {
    await exec(`insert into preview_sentinel (id) values ('demo') on conflict (id) do nothing`);
}
console.log('demo password for every account:', DEMO_PASSWORD);
await closeDb();
