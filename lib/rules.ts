import crypto from 'node:crypto';
import { query, tx } from './db';
import { HttpError } from './http';
import { hashPassword, verifyPassword, type SessionUser } from './auth';
import { loadModel, type Model } from './model';
import { allowedAttempts, quizState, syncCatalog, toAr, validateRegistration } from '@/src/logic';
import type { Question, Quiz } from '@/src/types';

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

// The catalog helpers in src/logic.ts are the same ones the UI renders from. The server
// loads the catalogue from the database and runs the exact same functions before it writes,
// so a client cannot talk its way past a rule the screen would have enforced.
async function modelWithCatalog(): Promise<Model> {
    const model = await loadModel();
    syncCatalog(model.quizzes, model.questions);
    return model;
}

/**
 * The catalogue the student's rules run against: only the quizzes of the courses he was approved
 * into. The unit-order gate is an order inside one course, so a catalogue built from every course
 * on the platform locks a student in a second course behind another course's unit ١, and lets a
 * quiz he never enrolled in be started by its id. The rows stay the full model: grading and the
 * offline package need the server's answer key.
 */
async function studentModel(userId: string): Promise<Model> {
    const model = await loadModel();
    const mine = new Set(model.enrollments
        .filter((enrollment) => enrollment.studentId === userId && enrollment.status === 'approved')
        .map((enrollment) => enrollment.courseId));
    syncCatalog(model.quizzes.filter((quiz) => mine.has(quiz.courseId)), model.questions);
    return model;
}

async function audit(actorId: string | null, action: string, detail: Record<string, unknown>) {
    try {
        await query('insert into audit_log (id, actor_id, action, detail) values ($1,$2,$3,$4)',
            [newId('log'), actorId, action, JSON.stringify(detail)]);
    } catch {
        /* auditing must never break the request */
    }
}

const submittedCount = (model: Model, studentId: string, quizId: string) =>
    model.attempts.filter((attempt) => attempt.studentId === studentId && attempt.quizId === quizId && attempt.status === 'submitted').length;

/* ------------------------------- accounts ------------------------------- */

export type RegisterInput = { name: string; email: string; password: string; studentNo: string; phone: string; teacherId: string };

/** The teachers a student may ask to join: active teacher accounts that already run a course. */
export async function joinableTeachers() {
    const { rows } = await query<any>(`
        select u.id, u.name, u.title, u.department, c.id as course_id
          from users u join courses c on c.teacher_id = u.id
         where u.role = 'teacher' and u.status = 'active'
         order by u.name`);
    return rows.map((row: any) => ({
        id: row.id as string, name: row.name as string,
        title: row.title ?? undefined, department: row.department ?? undefined,
        courseId: row.course_id as string,
    }));
}

/**
 * A student registers themselves, and chooses which teacher's class to join. The request waits
 * for the admin: no teacher accepts or rejects anybody.
 */
export async function registerAccount(input: RegisterInput) {
    const model = await modelWithCatalog();
    const errors = validateRegistration(model, { ...input, confirm: input.password, terms: true });
    if (Object.keys(errors).length) throw new HttpError(422, 'راجع الحقول المطلوبة', 'validation', { errors });

    const teacher = (await joinableTeachers()).find((item) => item.id === input.teacherId);
    if (!teacher) throw new HttpError(422, 'اختار المعلم اللي عايز تنضم لمجموعته', 'validation', { errors: { teacherId: 'اختار المعلم اللي عايز تنضم لمجموعته' } });

    const id = newId('u');
    const now = new Date().toISOString();
    await tx(async (q) => {
        await q(`insert into users (id, name, email, password_hash, role, student_no, phone, status, created_at)
                 values ($1,$2,$3,$4,'student',$5,$6,'pending',$7)`,
            [id, input.name.trim(), input.email.trim().toLowerCase(), hashPassword(input.password),
             input.studentNo.trim(), input.phone.trim() || null, now]);
        await q(`insert into enrollments (id, student_id, course_id, status, requested_at)
                 values ($1,$2,$3,'pending',$4)`, [newId('e'), id, teacher.courseId, now]);
    });
    await audit(id, 'register', { email: input.email.trim().toLowerCase(), teacherId: teacher.id });
    return { id, teacherName: teacher.name };
}

/**
 * The admin moves a student from one teacher's class to another. The enrollment follows the
 * student, so the old teacher loses them from the list and the new teacher gains them.
 */
export async function moveStudent(user: SessionUser, studentId: string, teacherId: string) {
    if (user.role !== 'admin') throw new HttpError(403, 'نقل الطلاب بين المعلمين لمسؤول النظام فقط');
    const student = (await query<{ id: string; name: string; role: string }>(
        'select id, name, role from users where id = $1', [studentId])).rows[0];
    if (!student || student.role !== 'student') throw new HttpError(404, 'الطالب مش موجود');

    const teacher = (await joinableTeachers()).find((item) => item.id === teacherId);
    if (!teacher) throw new HttpError(404, 'المعلم مش موجود أو لسه معندوش مقرر');

    const current = (await query<{ id: string; course_id: string }>(
        'select id, course_id from enrollments where student_id = $1 order by requested_at limit 1', [studentId])).rows[0];
    if (current && current.course_id === teacher.courseId) {
        return { changed: false, teacherName: teacher.name };
    }

    await tx(async (q) => {
        if (current) {
            await q('update enrollments set course_id = $2, decided_at = now(), decided_by = $3 where id = $1',
                [current.id, teacher.courseId, user.name]);
        } else {
            await q(`insert into enrollments (id, student_id, course_id, status, requested_at, decided_at, decided_by)
                     values ($1,$2,$3,'approved',now(),now(),$4)`, [newId('e'), studentId, teacher.courseId, user.name]);
        }
    });
    await audit(user.id, 'student_move', { studentId, teacherId: teacher.id, courseId: teacher.courseId });
    return { changed: true, teacherName: teacher.name };
}

/* ----------------------------- system admin ----------------------------- */

/**
 * The «مسؤول النظام» role arrived after the platform was live, so the role check in the
 * database is widened the first time an admin action runs. Every statement is idempotent, and
 * the app itself applies it, so a deployment needs no manual SQL step.
 */
let adminSchema: Promise<void> | null = null;
export function ensureAdminSchema(): Promise<void> {
    if (!adminSchema) {
        adminSchema = (async () => {
            await query(`do $$
declare c record;
begin
    for c in select conname from pg_constraint
              where conrelid = 'users'::regclass and contype = 'c'
                and pg_get_constraintdef(oid) ilike '%role%'
    loop
        execute format('alter table users drop constraint %I', c.conname);
    end loop;
exception when others then null;
end $$;`);
            // Four roles now: the administration («الإدارة») reads results without managing accounts.
            await query(`do $$ begin
    alter table users add constraint users_role_check check (role in ('student', 'teacher', 'admin', 'staff'));
exception when duplicate_object then null;
end $$;`);
            // Columns the administration dashboard needs. Added here as well as in the migration
            // file, so a plain deploy brings the schema with it and no manual SQL is required.
            await query('alter table users add column if not exists academic_year integer');
            await query('alter table courses add column if not exists academic_year integer');
            await query("create unique index if not exists users_one_admin on users (role) where role = 'admin'");
            await query(`do $$ begin
    alter table users drop constraint if exists users_status_check;
    alter table users add constraint users_status_check check (status in ('pending', 'active', 'rejected', 'inactive'));
exception when duplicate_object then null;
end $$;`);
        })().catch((error) => { adminSchema = null; throw error; });
    }
    return adminSchema;
}

export async function adminExists(): Promise<boolean> {
    await ensureAdminSchema();
    const { rows } = await query<{ n: number }>("select count(*)::int as n from users where role = 'admin'");
    return Number(rows[0]?.n || 0) > 0;
}

export type AccountInput = {
    role: 'teacher' | 'student' | 'staff';
    name: string; email: string; password: string;
    studentNo?: string; group?: string; phone?: string; title?: string; department?: string;
    /** 1..4 for a student. Left empty when the admin has not decided it yet. */
    academicYear?: number | null;
    /** Which teacher's class a new student joins. */
    teacherId?: string;
};

const invalid = (field: string, message: string) => new HttpError(422, message, 'validation', { errors: { [field]: message } });

function cleanAccount(model: Model, input: AccountInput) {
    const role = input.role === 'teacher' ? 'teacher' : input.role === 'staff' ? 'staff' : 'student';
    const name = String(input.name || '').trim();
    if (!name) throw invalid('name', 'الاسم مطلوب');
    if (name.replace(/\s/g, '').length < 3) throw invalid('name', 'الاسم لازم يكون ٣ أحرف على الأقل');
    if (!/^[\u0600-\u06FFa-zA-Z\s.\-']+$/.test(name)) throw invalid('name', 'الاسم حروف فقط بدون أرقام');

    const email = String(input.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid('email', 'صيغة البريد غير صحيحة');
    if (model.users.some((item) => item.email.toLowerCase() === email)) throw invalid('email', 'البريد ده مسجل بالفعل');

    const password = String(input.password || '');
    if (password.length < 8 || !/[0-9]/.test(password) || !/[a-zA-Z]/.test(password)) {
        throw invalid('password', 'كلمة المرور ٨ أحرف على الأقل وفيها حرف ورقم');
    }

    const studentNo = String(input.studentNo || '').trim();
    if (role === 'student') {
        if (!/^[0-9]{5,8}$/.test(studentNo)) throw invalid('studentNo', 'الرقم الجامعي لازم يكون من ٥ إلى ٨ أرقام');
        if (model.users.some((item) => (item.studentNo || '').trim() === studentNo)) throw invalid('studentNo', 'الرقم الجامعي مسجل لحساب تاني');
    }

    const phone = String(input.phone || '').trim();
    if (phone && !/^[0-9]{10,15}$/.test(phone)) throw invalid('phone', 'رقم الهاتف أرقام فقط، من ١٠ إلى ١٥ رقماً');

    // The year is set by the admin, never inferred from the university number.
    const yearRaw = input.academicYear === undefined || input.academicYear === null || String(input.academicYear) === ''
        ? null : Number(input.academicYear);
    if (yearRaw !== null && (!Number.isInteger(yearRaw) || yearRaw < 1 || yearRaw > 4)) {
        throw invalid('academicYear', 'السنة الدراسية من ١ إلى ٤');
    }

    return {
        academicYear: role === 'student' ? yearRaw : null,
        role, name, email, password, phone: phone || null,
        studentNo: role === 'student' ? studentNo : null,
        group: role === 'student' ? (String(input.group || '').trim() || null) : null,
        title: role === 'teacher' ? (String(input.title || '').trim() || null) : null,
        department: role === 'teacher' ? (String(input.department || '').trim() || null) : null,
    };
}

/**
 * The admin creates the account and the person enters with the password the admin typed, then
 * has to choose their own: the admin never keeps working knowledge of somebody else's password.
 */
export async function createAccount(user: SessionUser, input: AccountInput) {
    if (user.role !== 'admin') throw new HttpError(403, 'إنشاء الحسابات لمسؤول النظام فقط');
    await ensureAdminSchema();
    const model = await modelWithCatalog();
    const clean = cleanAccount(model, input);
    const id = newId('u');
    const now = new Date().toISOString();

    if (clean.role === 'student') {
        const teachers = await joinableTeachers();
        const teacher = input.teacherId ? teachers.find((item) => item.id === input.teacherId) : teachers[0];
        if (!teacher) throw new HttpError(409, 'مفيش معلم عليه مقرر يستقبل الطالب. اعمل حساب معلم ومقرره الأول.');
        await tx(async (q) => {
            await q(`insert into users (id, name, email, password_hash, role, student_no, academic_year, group_name, phone, status, must_change_password, created_at)
                     values ($1,$2,$3,$4,'student',$5,$6,$7,$8,'active',true,$9)`,
                [id, clean.name, clean.email, hashPassword(clean.password), clean.studentNo, clean.academicYear, clean.group, clean.phone, now]);
            await q(`insert into enrollments (id, student_id, course_id, status, requested_at, decided_at, decided_by)
                     values ($1,$2,$3,'approved',$4,$4,$5)`, [newId('e'), id, teacher.courseId, now, user.name]);
        });
    } else if (clean.role === 'staff') {
        // Administration: reads the performance dashboard, manages nothing. Provisioned only here.
        await query(`insert into users (id, name, email, password_hash, role, title, department, phone, status, must_change_password, created_at)
                     values ($1,$2,$3,$4,'staff',$5,$6,$7,'active',true,$8)`,
            [id, clean.name, clean.email, hashPassword(clean.password), clean.title, clean.department, clean.phone, now]);
    } else {
        await tx(async (q) => {
            await q(`insert into users (id, name, email, password_hash, role, title, department, phone, status, must_change_password, created_at)
                     values ($1,$2,$3,$4,'teacher',$5,$6,$7,'active',true,$8)`,
                [id, clean.name, clean.email, hashPassword(clean.password), clean.title, clean.department, clean.phone, now]);
            // A teacher without a class can never receive a student, so the account comes with its
            // own course. The admin still does nothing else with it.
            await q(`insert into courses (id, name, code, teacher_id, term) values ($1,$2,$3,$4,$5)`,
                [newId('c'), `مقرر ${clean.name}`, `T-${crypto.randomUUID().slice(0, 6).toUpperCase()}`, id, String(new Date().getFullYear())]);
        });
    }

    await audit(user.id, 'account_create', { id, role: clean.role, email: clean.email });
    return { id, role: clean.role, name: clean.name, email: clean.email };
}

export type AccountEdit = {
    accountId: string; name?: string; email?: string;
    studentNo?: string; group?: string; title?: string; department?: string;
    /** 1..4, or null to clear it. Assigned by the admin; the dashboard never guesses it. */
    academicYear?: number | null;
};

/**
 * Correcting an account the admin already created: a name typed wrong, an email that should be the
 * university one, a number or a group that changed. Same rules as creating it, so a fix can never
 * put in something the create form would have refused.
 */
export async function updateAccount(user: SessionUser, input: AccountEdit) {
    if (user.role !== 'admin') throw new HttpError(403, 'تعديل الحسابات لمسؤول النظام فقط');
    await ensureAdminSchema();
    if (input.academicYear !== undefined && input.academicYear !== null) {
        const year = Number(input.academicYear);
        if (!Number.isInteger(year) || year < 1 || year > 4) throw new HttpError(422, 'السنة الدراسية من ١ إلى ٤', 'validation', { errors: { academicYear: 'السنة الدراسية من ١ إلى ٤' } });
    }
    const target = (await query<any>(
        'select id, name, role, email, student_no, group_name, title, department from users where id = $1',
        [input.accountId])).rows[0];
    if (!target) throw new HttpError(404, 'الحساب مش موجود');
    if (target.role === 'admin') throw new HttpError(403, 'بيانات حساب مسؤول النظام بتتعدل من صفحة بياناته');

    // A partial update (say, only the year) must not re-judge fields it was not asked to change.
    const name = input.name === undefined ? target.name : String(input.name).trim();
    if (input.name !== undefined) {
        if (!name) throw invalid('name', 'الاسم مطلوب');
        if (name.replace(/\s/g, '').length < 3) throw invalid('name', 'الاسم لازم يكون ٣ أحرف على الأقل');
        if (!/^[\u0600-\u06FFa-zA-Z\s.\-']+$/.test(name)) throw invalid('name', 'الاسم حروف فقط بدون أرقام');
    }

    const email = input.email === undefined ? target.email : String(input.email).trim().toLowerCase();
    if (input.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid('email', 'صيغة البريد غير صحيحة');
    const emailTaken = (await query('select id from users where lower(email) = $1 and id <> $2', [email, target.id])).rows[0];
    if (emailTaken) throw invalid('email', 'البريد ده مسجل بالفعل');

    let studentNo = target.student_no;
    let group = target.group_name;
    if (target.role === 'student') {
        const raw = String(input.studentNo ?? target.student_no ?? '').trim();
        // The university numbers already on the platform run from five to eight digits.
        if (!/^[0-9]{5,8}$/.test(raw)) throw invalid('studentNo', 'الرقم الجامعي من ٥ إلى ٨ أرقام');
        const taken = (await query('select id from users where student_no = $1 and id <> $2', [raw, target.id])).rows[0];
        if (taken) throw invalid('studentNo', 'الرقم الجامعي مسجل لحساب تاني');
        studentNo = raw;
        group = String(input.group ?? target.group_name ?? '').trim() || null;
    }
    const title = target.role === 'teacher' ? (String(input.title ?? target.title ?? '').trim() || null) : target.title;
    const department = target.role === 'teacher' ? (String(input.department ?? target.department ?? '').trim() || null) : target.department;

    // Only a student carries a year, and only the admin sets it.
    const year = target.role === 'student'
        ? (input.academicYear === undefined
            ? ((await query<any>('select academic_year from users where id = $1', [target.id])).rows[0]?.academic_year ?? null)
            : (input.academicYear === null ? null : Number(input.academicYear)))
        : null;

    await query('update users set name = $2, email = $3, student_no = $4, group_name = $5, title = $6, department = $7, academic_year = $8 where id = $1',
        [target.id, name, email, studentNo, group, title, department, year]);
    await audit(user.id, 'account_update', { accountId: target.id, email, academicYear: year });
    return { id: target.id, name, email, studentNo, group, academicYear: year };
}

/**
 * Switching an account off, or back on. A stopped account cannot sign in at all, and every
 * session it already had is cut so the change takes effect immediately.
 */
export async function setAccountActive(user: SessionUser, accountId: string, active: boolean) {
    if (user.role !== 'admin') throw new HttpError(403, 'إيقاف الحسابات أو تفعيلها لمسؤول النظام فقط');
    const target = (await query<{ id: string; name: string; role: string; status: string }>(
        'select id, name, role, status from users where id = $1', [accountId])).rows[0];
    if (!target) throw new HttpError(404, 'الحساب مش موجود');
    if (target.role === 'admin') throw new HttpError(403, 'حساب مسؤول النظام مبيتوقفش من هنا');
    if (target.status === 'inactive' && active === false) return { id: target.id, status: 'inactive' };

    await tx(async (q) => {
        await q('update users set status = $2 where id = $1', [accountId, active ? 'active' : 'inactive']);
        if (!active) await q('delete from sessions where user_id = $1', [accountId]);
    });
    await audit(user.id, active ? 'account_enable' : 'account_disable', { accountId, role: target.role });
    return { id: target.id, status: active ? 'active' : 'inactive' };
}

/**
 * First run only: the platform has no admin yet, so whoever sets it up creates the one admin
 * account. Once an admin exists the database refuses a second one and this refuses to run.
 */
export async function setupFirstAdmin(input: { name?: string; email: string; password: string }) {
    if (await adminExists()) throw new HttpError(409, 'فيه حساب مسؤول نظام بالفعل. سجّل دخولك بيه.');
    const model = await modelWithCatalog();
    const clean = cleanAccount(model, {
        role: 'teacher', email: input.email, password: input.password,
        name: String(input.name || '').trim() || 'مسؤول النظام',
    });
    const id = newId('u');
    try {
        await query(`insert into users (id, name, email, password_hash, role, status, must_change_password, created_at)
                     values ($1,$2,$3,$4,'admin','active',false,$5)`,
            [id, clean.name, clean.email, hashPassword(clean.password), new Date().toISOString()]);
    } catch (error: any) {
        if (error?.code === '23505') throw new HttpError(409, 'فيه حساب مسؤول نظام بالفعل. سجّل دخولك بيه.');
        throw error;
    }
    await audit(id, 'admin_setup', { email: clean.email });
    return { id, name: clean.name };
}

export async function loginAccount(email: string, password: string, role: 'student' | 'teacher' | 'admin' | 'staff') {
    const { rows } = await query<any>('select * from users where lower(email) = lower($1)', [email.trim()]);
    const user = rows[0];
    if (!user || user.role !== role || !verifyPassword(password, user.password_hash)) {
        throw new HttpError(401, 'البريد الإلكتروني أو كلمة المرور غير صحيحة');
    }
    if (user.role === 'student' && user.status === 'pending') {
        throw new HttpError(403, 'حسابك بانتظار موافقة مسؤول النظام، لا يمكن الدخول الآن', 'pending', { status: 'pending' });
    }
    if (user.role === 'student' && user.status === 'rejected') {
        throw new HttpError(403, 'تم رفض طلب التسجيل، راجع مسؤول النظام', 'rejected', { status: 'rejected' });
    }
    if (user.status === 'inactive') {
        throw new HttpError(403, 'حسابك موقوف. كلّم مسؤول النظام.', 'inactive', { status: 'inactive' });
    }
    await audit(user.id, 'login', { role });
    return { id: user.id as string, name: user.name as string };
}

export async function changePassword(userId: string, current: string, next: string, keepTokenHash?: string) {
    const { rows } = await query<any>('select password_hash, must_change_password from users where id = $1', [userId]);
    if (!rows[0]) throw new HttpError(404, 'الحساب مش موجود');
    // A student whose password was reset by the teacher is inside a session that was created with
    // the temporary password, so that session may set a new one without repeating it. Every other
    // change still has to prove the current password.
    const forced = Boolean(rows[0].must_change_password);
    if (!forced && !verifyPassword(current, rows[0].password_hash)) {
        throw new HttpError(400, 'كلمة المرور الحالية غير صحيحة');
    }
    if (!next || next.length < 8 || !/[0-9]/.test(next) || !/[a-zA-Z]/.test(next)) {
        throw new HttpError(400, 'كلمة المرور الجديدة لازم تكون ٨ أحرف على الأقل وفيها حرف ورقم');
    }
    if (!forced && next === current) throw new HttpError(400, 'كلمة المرور الجديدة لازم تختلف عن الحالية');
    await query('update users set password_hash = $2, must_change_password = false where id = $1', [userId, hashPassword(next)]);
    // Sign out every other device; the session that made the change keeps working.
    if (keepTokenHash) {
        await query('delete from sessions where user_id = $1 and token_hash <> $2', [userId, keepTokenHash]);
    } else {
        await query('delete from sessions where user_id = $1', [userId]);
    }
    await audit(userId, 'password_change', {});
}

export async function updateProfile(userId: string, patch: Record<string, unknown>) {
    const model = await modelWithCatalog();
    const user = model.users.find((item) => item.id === userId);
    if (!user) throw new HttpError(404, 'الحساب مش موجود');

    if (typeof patch.photo === 'string' || patch.photo === null) {
        const photo = patch.photo as string | null;
        if (photo !== null) {
            if (!/^data:image\/(jpeg|png|webp);base64,/.test(photo)) throw new HttpError(400, 'صيغة الصورة غير مدعومة');
            if (photo.length > 400_000) throw new HttpError(400, 'الصورة كبيرة. اختار صورة أصغر.');
        }
        await query('update users set photo = $2 where id = $1', [userId, photo]);
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    const push = (column: string, value: unknown) => { values.push(value); fields.push(`${column} = $${values.length}`); };

    if (typeof patch.name === 'string') {
        const name = patch.name.trim();
        if (!name) throw new HttpError(400, 'الاسم مطلوب');
        if (name.replace(/\s/g, '').length < 3) throw new HttpError(400, 'الاسم لازم يكون ٣ أحرف على الأقل');
        if (!/^[\u0600-\u06FFa-zA-Z\s.\-']+$/.test(name)) throw new HttpError(400, 'الاسم حروف فقط بدون أرقام (النقطة والشرطة مسموحين)');
        push('name', name);
    }
    if (typeof patch.phone === 'string') {
        const phone = patch.phone.trim();
        if (phone && !/^[0-9]{10,15}$/.test(phone)) throw new HttpError(400, 'رقم الهاتف أرقام فقط، من ١٠ إلى ١٥ رقماً');
        push('phone', phone || null);
    }
    if (typeof patch.studentNo === 'string' && user.role === 'student') {
        const studentNo = patch.studentNo.trim();
        const savedNo = (user.studentNo || '').trim();
        if (studentNo !== savedNo && !/^[0-9]{5,8}$/.test(studentNo)) throw new HttpError(400, 'الرقم الجامعي لازم يكون من ٥ إلى ٨ أرقام');
        const taken = model.users.some((item) => item.id !== userId && item.studentNo === studentNo);
        if (taken) throw new HttpError(409, 'الرقم الجامعي مسجل لحساب تاني');
        push('student_no', studentNo);
    }
    if (typeof patch.group === 'string' && user.role === 'student') push('group_name', patch.group.trim() || null);
    if (typeof patch.title === 'string' && user.role === 'teacher') push('title', patch.title.trim() || null);
    if (typeof patch.department === 'string' && user.role === 'teacher') push('department', patch.department.trim() || null);

    if (fields.length) {
        values.push(userId);
        await query(`update users set ${fields.join(', ')} where id = $${values.length}`, values);
    }
    await audit(userId, 'profile_update', { fields: fields.length });
}

/* ------------------------------- attempts ------------------------------- */

const OFFLINE_GRACE_SEC = 120;

/** An offline attempt may not outlive the window the teacher set. */
function offlineDeadline(quiz: { timeLimitMin: number; closesAt?: string }): Date {
    const natural = Date.now() + (quiz.timeLimitMin * 60 + OFFLINE_GRACE_SEC) * 1000;
    if (quiz.closesAt) return new Date(Math.min(natural, new Date(quiz.closesAt).getTime() + OFFLINE_GRACE_SEC * 1000));
    return new Date(natural);
}

type OpenedAttempt = { id: string; token: string | null; deadlineAt: string | null };

/**
 * Opens (or reuses) an attempt. The online path passes no deviceId and behaves exactly as before.
 * The offline path binds the attempt to one device and stamps a server-side deadline, so a result
 * that arrives later can be recognised as late even though the clock ran on the phone.
 */
async function openAttempt(user: SessionUser, quizId: string, restart: boolean, deviceId?: string): Promise<OpenedAttempt> {
    if (user.role !== 'student') throw new HttpError(403, 'ده إجراء للطلاب فقط');
    if (user.status !== 'active') throw new HttpError(403, 'حسابك مش مُفعّل لسه');

    const model = await studentModel(user.id);
    const enrolled = model.enrollments.some((enrollment) => enrollment.studentId === user.id && enrollment.status === 'approved');
    if (!enrolled) throw new HttpError(403, 'مش مسجّل في المقرر');

    const quiz = model.quizzes.find((item) => item.id === quizId && item.published);
    if (!quiz) throw new HttpError(404, 'الاختبار غير متاح');
    const questions = model.questions.filter((question) => question.quizId === quizId);
    if (!questions.length) throw new HttpError(409, 'الاختبار مفيهوش أسئلة منشورة');

    const open = model.attempts.find((attempt) => attempt.studentId === user.id && attempt.quizId === quizId && attempt.status === 'in_progress');
    if (open) {
        if (deviceId) {
            const { rows: existing } = await query<any>('select device_id, offline_token, deadline_at from attempts where id = $1', [open.id]);
            const row = existing[0];
            if (row && row.device_id && row.device_id !== deviceId) {
                throw new HttpError(409, 'الاختبار ده مفتوح على جهاز تاني. اقفله من الجهاز الأول أو سلّمه قبل ما تفتحه هنا.');
            }
            if (!restart) {
                // Same device asking again: hand back the same attempt, token and deadline.
                let token = row?.offline_token ?? null;
                let deadline = row?.deadline_at ?? null;
                if (!token || !deadline) {
                    token = crypto.randomBytes(24).toString('hex');
                    deadline = offlineDeadline(quiz);
                    await query("update attempts set mode = 'offline', device_id = $2, offline_token = $3, deadline_at = $4 where id = $1",
                        [open.id, deviceId, token, deadline]);
                }
                return { id: open.id, token, deadlineAt: new Date(deadline).toISOString() };
            }
        } else if (!restart) {
            return { id: open.id, token: null, deadlineAt: null };
        }
        await query('delete from attempts where id = $1 and status = $2', [open.id, 'in_progress']);
        model.attempts = model.attempts.filter((attempt) => attempt.id !== open.id);
    }

    const state = quizState(model, user.id, quizId);
    if (state === 'locked') throw new HttpError(409, 'الاختبار مقفول لحد ما تجاوز الاختبار اللي قبله');
    if (state === 'passed') throw new HttpError(409, 'انت اجتزت الاختبار ده بالفعل');
    // The teacher's window is enforced here, before any attempt row exists.
    if (quiz.opensAt && Date.now() < new Date(quiz.opensAt).getTime()) {
        throw new HttpError(409, 'الاختبار ده لسه مفتحش. الوقت المسموح لبدايته لسه مجاش.');
    }
    if (quiz.closesAt && Date.now() > new Date(quiz.closesAt).getTime()) {
        throw new HttpError(409, 'وقت الاختبار ده خلص، مينفعش تبدأه دلوقتي.');
    }

    const allowed = allowedAttempts(model, user.id, quizId);
    const used = submittedCount(model, user.id, quizId);
    if (used >= allowed) throw new HttpError(409, 'استفدت كل المحاولات المسموحة في الاختبار ده');

    const { rows } = await query<{ next: number }>(
        'select coalesce(max(attempt_no), 0) + 1 as next from attempts where student_id = $1 and quiz_id = $2',
        [user.id, quizId]
    );
    const id = newId('a');
    const token = deviceId ? crypto.randomBytes(24).toString('hex') : null;
    const deadline = deviceId ? offlineDeadline(quiz) : null;
    try {
        await query(
            `insert into attempts (id, student_id, quiz_id, attempt_no, mode, device_id, offline_token, deadline_at)
             values ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [id, user.id, quizId, rows[0].next, deviceId ? 'offline' : 'online', deviceId ?? null, token, deadline]
        );
    } catch (error) {
        // A simultaneous start already opened one: use it instead of failing.
        const again = (await query<{ id: string }>(
            "select id from attempts where student_id = $1 and quiz_id = $2 and status = 'in_progress'", [user.id, quizId])).rows[0];
        if (again) {
            if (deviceId) {
                const { rows: row2 } = await query<any>('select device_id, offline_token, deadline_at from attempts where id = $1', [again.id]);
                const existing = row2[0];
                if (existing?.device_id && existing.device_id !== deviceId) {
                    throw new HttpError(409, 'الاختبار ده مفتوح على جهاز تاني. اقفله من الجهاز الأول أو سلّمه قبل ما تفتحه هنا.');
                }
                return { id: again.id, token: existing?.offline_token ?? null, deadlineAt: existing?.deadline_at ? new Date(existing.deadline_at).toISOString() : null };
            }
            return { id: again.id, token: null, deadlineAt: null };
        }
        throw error;
    }
    await audit(user.id, deviceId ? 'attempt_start_offline' : 'attempt_start', { quizId, attemptId: id });
    return { id, token, deadlineAt: deadline ? deadline.toISOString() : null };
}

export async function startAttempt(user: SessionUser, quizId: string, restart: boolean): Promise<string> {
    const opened = await openAttempt(user, quizId, restart);
    return opened.id;
}

export type OfflineQuestion = {
    id: string; position: number; topic: string; text: string; explanation: string; lessonId: string;
    options: { id: string; text: string }[]; correctOptionId: string;
};

export type OfflinePackage = {
    attemptId: string; token: string; deadlineAt: string; deviceId: string;
    quiz: { id: string; title: string; timeLimitMin: number; passScore: number };
    questions: OfflineQuestion[];
};

/**
 * Hands the device everything it needs to run the quiz with no connection: the questions, the
 * answer key (the same feedback the online exam already shows after each answer), and a token
 * the server can later match to this one attempt.
 */
export async function downloadOfflineQuiz(user: SessionUser, quizId: string, deviceId: string): Promise<OfflinePackage> {
    if (!deviceId || deviceId.length < 8) throw new HttpError(400, 'معرّف الجهاز ناقص');
    const opened = await openAttempt(user, quizId, false, deviceId);
    if (!opened.token || !opened.deadlineAt) throw new HttpError(409, 'مش قادرين نجهز نسخة أوفلاين للمحاولة دي');

    const model = await studentModel(user.id);
    const quiz = model.quizzes.find((item) => item.id === quizId)!;
    const questions = model.questions
        .filter((question) => question.quizId === quizId)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((question) => ({
            id: question.id,
            position: question.position ?? 0,
            topic: question.topic,
            text: question.text,
            explanation: question.explanation || '',
            lessonId: question.lessonId || '',
            options: question.options.map((option) => ({ id: option.id, text: option.text })),
            correctOptionId: question.correctOptionId,
        }));
    await audit(user.id, 'offline_download', { quizId, attemptId: opened.id, deviceId });
    return {
        attemptId: opened.id,
        token: opened.token,
        deadlineAt: opened.deadlineAt,
        deviceId,
        quiz: { id: quiz.id, title: quiz.title, timeLimitMin: quiz.timeLimitMin, passScore: quiz.passScore },
        questions,
    };
}

/**
 * Takes a result the phone held while it had no connection. The score is recomputed from the
 * server's own answer key, never from anything the phone claims. A second sync of the same
 * token writes nothing and returns what was already stored.
 */
export async function syncOfflineAttempt(
    user: SessionUser,
    token: string,
    answers: { questionId: string; optionId: string | null }[],
    clientDurationSec: number
) {
    if (user.role !== 'student') throw new HttpError(403, 'ده إجراء للطلاب فقط');
    if (!token) throw new HttpError(400, 'التوكن ناقص');

    const { rows } = await query<any>('select * from attempts where offline_token = $1', [token]);
    const attempt = rows[0];
    if (!attempt) throw new HttpError(404, 'المحاولة دي مش معروفة على السيرفر');
    if (attempt.student_id !== user.id) throw new HttpError(403, 'المحاولة دي مش بتاعتك');
    if (attempt.status === 'submitted') {
        return {
            alreadySynced: true, attemptId: attempt.id, score: attempt.score ?? 0,
            passed: Boolean(attempt.passed), late: Boolean(attempt.late),
        };
    }

    const model = await studentModel(user.id);
    const quiz = model.quizzes.find((item) => item.id === attempt.quiz_id);
    if (!quiz) throw new HttpError(404, 'الاختبار مش موجود');
    const questions = model.questions.filter((question) => question.quizId === quiz.id);
    if (!questions.length) throw new HttpError(409, 'الاختبار مفيهوش أسئلة');

    const deadline = attempt.deadline_at ? new Date(attempt.deadline_at).getTime() : null;
    const late = deadline !== null && Date.now() > deadline;
    const chosen = new Map<string, string | null>();
    (Array.isArray(answers) ? answers : []).forEach((answer) => {
        if (answer && typeof answer.questionId === 'string') chosen.set(answer.questionId, answer.optionId ?? null);
    });

    let correctCount = 0;
    for (const question of questions) {
        const optionId = chosen.get(question.id) ?? null;
        const option = question.options.find((item) => item.id === optionId) || null;
        const correct = Boolean(option) && option!.id === question.correctOptionId;
        if (correct) correctCount += 1;
        const correctOption = question.options.find((item) => item.id === question.correctOptionId);
        await query(
            `insert into attempt_answers
               (attempt_id, question_id, option_id, correct, position, topic, lesson_id,
                question_text, explanation, options, correct_option_id, chosen_text, correct_text)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
             on conflict (attempt_id, question_id) do nothing`,
            [attempt.id, question.id, option ? option.id : null, correct, question.position ?? null, question.topic,
             question.lessonId || null, question.text, question.explanation || '',
             JSON.stringify(question.options), question.correctOptionId, option ? option.text : null,
             correctOption ? correctOption.text : null]
        );
    }

    const score = Math.round((correctCount / questions.length) * 100);
    const passed = score >= quiz.passScore;
    const limitSec = quiz.timeLimitMin * 60;
    const durationSec = Math.max(0, Math.min(limitSec, Math.round(Number(clientDurationSec) || 0)));

    const { rows: done } = await query<{ id: string }>(
        `update attempts
            set status = 'submitted', submitted_at = now(), score = $2, passed = $3,
                duration_sec = $4, auto_submitted = false, late = $5, snapshot = $6
          where id = $1 and status = 'in_progress'
          returning id`,
        [attempt.id, score, passed, durationSec, late, JSON.stringify(snapshotOf(questions))]
    );
    if (!done.length) {
        const again = (await query<any>('select score, passed, late from attempts where id = $1', [attempt.id])).rows[0];
        return {
            alreadySynced: true, attemptId: attempt.id, score: again?.score ?? 0,
            passed: Boolean(again?.passed), late: Boolean(again?.late),
        };
    }
    await audit(user.id, 'attempt_sync_offline', { attemptId: attempt.id, score, passed, late });
    return { alreadySynced: false, attemptId: attempt.id, score, passed, late, correct: correctCount, total: questions.length };
}

function snapshotOf(questions: Question[]) {
    return { questions: questions.map((question) => ({
        id: question.id, quizId: question.quizId, position: question.position, lessonId: question.lessonId,
        topic: question.topic, text: question.text, explanation: question.explanation,
        options: question.options, correctOptionId: question.correctOptionId,
    })) };
}

export async function finalizeAttempt(attemptId: string, auto: boolean) {
    const model = await modelWithCatalog();
    const attempt = model.attempts.find((item) => item.id === attemptId);
    if (!attempt) throw new HttpError(404, 'المحاولة مش موجودة');
    const quiz = model.quizzes.find((item) => item.id === attempt.quizId);
    if (!quiz) throw new HttpError(404, 'الاختبار مش موجود');

    const questions = model.questions.filter((question) => question.quizId === attempt.quizId);
    const answers = attempt.answers;
    const total = questions.length || 1;
    const correct = answers.filter((answer) => answer.correct).length;
    const score = Math.round((correct / total) * 100);
    const passed = score >= quiz.passScore;
    const started = new Date(attempt.startedAt).getTime();
    const limitSec = quiz.timeLimitMin * 60;
    const elapsed = Math.round(((auto ? started + limitSec * 1000 : Date.now()) - started) / 1000);
    const durationSec = Math.max(0, Math.min(limitSec, elapsed));

    const { rows } = await query<{ id: string }>(
        `update attempts
            set status = 'submitted', submitted_at = now(), score = $2, passed = $3,
                duration_sec = $4, auto_submitted = $5, snapshot = $6
          where id = $1 and status = 'in_progress'
          returning id`,
        [attemptId, score, passed, durationSec, auto, JSON.stringify(snapshotOf(questions))]
    );
    if (!rows.length) throw new HttpError(409, 'المحاولة دي اتسلّمت بالفعل');
    await audit(attempt.studentId, 'attempt_submit', { attemptId, score, passed, auto });
    return { attemptId, score, passed, correct, total };
}

export async function answerQuestion(user: SessionUser, questionId: string, optionId: string) {
    if (user.role !== 'student') throw new HttpError(403, 'ده إجراء للطلاب فقط');
    const model = await studentModel(user.id);
    const attempt = model.attempts.find((item) => item.studentId === user.id && item.status === 'in_progress');
    if (!attempt) throw new HttpError(409, 'مفيش محاولة جارية');
    const quiz = model.quizzes.find((item) => item.id === attempt.quizId);
    if (!quiz) throw new HttpError(404, 'الاختبار مش موجود');

    if (Date.now() - new Date(attempt.startedAt).getTime() > quiz.timeLimitMin * 60000) {
        await finalizeAttempt(attempt.id, true);
        throw new HttpError(409, 'انتهى وقت الاختبار وتم تسليم إجاباتك', 'expired', { expired: true });
    }

    const question = model.questions.find((item) => item.id === questionId && item.quizId === attempt.quizId);
    if (!question) throw new HttpError(404, 'السؤال مش من ضمن المحاولة');
    if (attempt.answers.some((answer) => answer.questionId === questionId)) {
        throw new HttpError(409, 'الإجابة اتقفلت بعد التأكيد ومينفعش تتغير');
    }
    const option = question.options.find((item) => item.id === optionId);
    if (!option) throw new HttpError(400, 'الاختيار مش من ضمن السؤال');

    const correct = option.id === question.correctOptionId;
    const correctOption = question.options.find((item) => item.id === question.correctOptionId);
    // The answer keeps its own copy of the question, the options, the explanation and both texts.
    // Question rows are replaced whenever a teacher saves the quiz, so nothing here may depend on
    // those rows still existing: the student's choice has to outlive them.
    const inserted = await query(
        `insert into attempt_answers
           (attempt_id, question_id, option_id, correct, position, topic, lesson_id,
            question_text, explanation, options, correct_option_id, chosen_text, correct_text)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         on conflict (attempt_id, question_id) do nothing returning question_id`,
        [attempt.id, questionId, optionId, correct, question.position ?? null, question.topic,
         question.lessonId || null, question.text, question.explanation || '',
         JSON.stringify(question.options), question.correctOptionId, option.text, correctOption?.text ?? null]
    );
    if (!inserted.rows.length) throw new HttpError(409, 'الإجابة اتقفلت بعد التأكيد ومينفعش تتغير');
    return { correct, correctOptionId: question.correctOptionId, explanation: question.explanation };
}

export async function submitCurrentAttempt(user: SessionUser) {
    if (user.role !== 'student') throw new HttpError(403, 'ده إجراء للطلاب فقط');
    const { rows } = await query<{ id: string }>(
        "select id from attempts where student_id = $1 and status = 'in_progress' order by started_at desc limit 1", [user.id]);
    if (!rows[0]) throw new HttpError(409, 'مفيش محاولة جارية');
    return finalizeAttempt(rows[0].id, false);
}

/* ------------------------------ enrollments ----------------------------- */

async function requireTeacherCourse(teacherId: string, courseId: string) {
    const { rows } = await query<{ id: string }>('select id from courses where id = $1 and teacher_id = $2', [courseId, teacherId]);
    if (!rows[0]) throw new HttpError(403, 'المقرر ده مش بتاعك');
}

// Adding and removing students belongs to «مسؤول النظام» alone. A teacher can no longer approve
// a registration into the course, and can no longer delete a student.
export async function decideEnrollment(user: SessionUser, enrollmentId: string, action: 'approve' | 'reject', reason: string) {
    if (user.role !== 'admin') throw new HttpError(403, 'قرارات التسجيل بقت عند مسؤول النظام');
    const { rows } = await query<any>('select * from enrollments where id = $1', [enrollmentId]);
    const enrollment = rows[0];
    if (!enrollment) throw new HttpError(404, 'الطلب مش موجود');
    if (enrollment.status !== 'pending') throw new HttpError(409, 'الطلب ده اتراجع فيه بالفعل');

    const status = action === 'approve' ? 'approved' : 'rejected';
    await tx(async (q) => {
        await q(`update enrollments set status = $2, decided_at = now(), decided_by = $3, decision_note = $4 where id = $1`,
            [enrollmentId, status, user.name, action === 'reject' ? (reason || null) : null]);
        await q('update users set status = $2 where id = $1',
            [enrollment.student_id, action === 'approve' ? 'active' : 'rejected']);
    });
    await audit(user.id, `enrollment_${action}`, { enrollmentId, studentId: enrollment.student_id });
}

export async function updateStudentNumber(user: SessionUser, studentId: string, studentNoRaw: string) {
    // The number is account data: the admin types it when the account is created, and only the
    // admin changes it. A teacher reads it.
    if (user.role !== 'admin') throw new HttpError(403, 'تعديل بيانات الحساب بقى عند مسؤول النظام');
    const model = await modelWithCatalog();
    const student = model.users.find((item) => item.id === studentId);
    if (!student || student.role !== 'student') throw new HttpError(404, 'الطالب مش موجود');

    const studentNo = String(studentNoRaw || '').trim();
    const savedNo = (student.studentNo || '').trim();
    if (studentNo === savedNo) return { studentNo: savedNo, changed: false };
    if (!/^[0-9]{5,8}$/.test(studentNo)) throw new HttpError(400, 'الرقم الجامعي لازم يكون من ٥ إلى ٨ أرقام');
    const taken = model.users.some((item) => item.id !== studentId && item.studentNo === studentNo);
    if (taken) throw new HttpError(409, 'الرقم الجامعي مسجل لحساب تاني');
    await query('update users set student_no = $2 where id = $1', [studentId, studentNo]);
    await audit(user.id, 'student_number_update', { studentId, studentNo });
    return { studentNo, changed: true };
}

const TEMP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function temporaryPassword(): string {
    const bytes = crypto.randomBytes(10);
    let body = '';
    for (const byte of bytes) body += TEMP_ALPHABET[byte % TEMP_ALPHABET.length];
    // Guarantee the policy the login screen enforces: at least one letter and one digit.
    return `Ms${body}7`;
}

export async function resetStudentPassword(user: SessionUser, studentId: string) {
    if (user.role !== 'admin') throw new HttpError(403, 'كلمات المرور بتتغير من مسؤول النظام فقط');
    const target = (await query<{ id: string; name: string; role: string }>(
        'select id, name, role from users where id = $1', [studentId])).rows[0];
    if (!target) throw new HttpError(404, 'الحساب مش موجود');
    if (target.role === 'admin') throw new HttpError(403, 'كلمة مرور مسؤول النظام بتتغير من بياناته، مش من هنا');

    const password = temporaryPassword();
    await tx(async (q) => {
        await q('update users set password_hash = $2, must_change_password = true where id = $1',
            [studentId, hashPassword(password)]);
        // Every existing session for that student ends, so the new password is the only way in.
        await q('delete from sessions where user_id = $1', [studentId]);
    });
    await audit(user.id, 'student_password_reset', { studentId, name: target.name });
    // Returned once, to the teacher who asked. It is never stored anywhere in readable form.
    return { password, name: target.name };
}

/**
 * Removing an administration account. Staff own no course and no attempt, so nothing else is
 * touched; this exists so an account created by mistake can be taken back.
 */
export async function deleteStaff(user: SessionUser, staffId: string) {
    if (user.role !== 'admin') throw new HttpError(403, 'حذف حسابات الإدارة لمسؤول النظام فقط');
    const target = (await query<{ id: string; name: string; role: string }>(
        'select id, name, role from users where id = $1', [staffId])).rows[0];
    if (!target) throw new HttpError(404, 'الحساب مش موجود');
    if (target.role !== 'staff') throw new HttpError(400, 'الحساب ده مش حساب إدارة');
    await query('delete from users where id = $1', [staffId]);
    await audit(user.id, 'staff_delete', { staffId, name: target.name });
    return { name: target.name };
}

export async function deleteStudent(user: SessionUser, studentId: string) {
    if (user.role !== 'admin') throw new HttpError(403, 'حذف الطلاب بقى عند مسؤول النظام');
    const target = (await query<{ id: string; name: string; role: string }>(
        'select id, name, role from users where id = $1', [studentId])).rows[0];
    if (!target) throw new HttpError(404, 'الطالب مش موجود');
    // An administration account is removed through the same row action, but it owns no course and
    // no attempt, so nothing cascades with it.
    if (target.role === 'staff') return deleteStaff(user, studentId);
    if (target.role !== 'student') throw new HttpError(403, 'مينفعش تحذف حساب معلم');

    // The student's enrollment, attempts, answers, overrides and sessions go with the account
    // through the foreign keys; the audit trail that named them is cleared so nothing dangles.
    await tx(async (q) => {
        await q(`delete from audit_log where actor_id = $1 or (detail->>'studentId') = $1`, [studentId]);
        await q('delete from users where id = $1', [studentId]);
    });
    await audit(user.id, 'student_delete', { studentId, name: target.name });
    return { id: target.id, name: target.name };
}

/**
 * Deleting a teacher account. His course goes with him (quizzes, lessons, enrollments and
 * announcements all cascade from the course row), so the delete is refused while anybody is
 * still attached to that course: a student in his class, a request waiting for a decision, or a
 * graded attempt that would take a student's history with it.
 */
export async function deleteTeacher(user: SessionUser, teacherId: string) {
    if (user.role !== 'admin') throw new HttpError(403, 'حذف المعلمين لمسؤول النظام فقط');
    const target = (await query<{ id: string; name: string; role: string }>(
        'select id, name, role from users where id = $1', [teacherId])).rows[0];
    if (!target) throw new HttpError(404, 'المعلم مش موجود');
    if (target.role !== 'teacher') throw new HttpError(403, 'الحساب ده مش حساب معلم');

    const counts = (await query<{ students: number; pending: number; attempts: number }>(`
        select
          (select count(*)::int from enrollments e join courses c on c.id = e.course_id
            where c.teacher_id = $1 and e.status = 'approved') as students,
          (select count(*)::int from enrollments e join courses c on c.id = e.course_id
            where c.teacher_id = $1 and e.status = 'pending') as pending,
          (select count(*)::int from attempts a join quizzes q on q.id = a.quiz_id
             join courses c on c.id = q.course_id where c.teacher_id = $1) as attempts`,
        [teacherId])).rows[0];

    if (counts.students) {
        throw new HttpError(409,
            `المعلم ده لسه عنده ${toAr(counts.students)} طالب في مقرره. انقلهم لمعلم تاني أو احذفهم الأول، وبعدها ينفع تحذف حسابه.`,
            'teacher_has_students', counts);
    }
    if (counts.pending) {
        throw new HttpError(409,
            `فيه ${toAr(counts.pending)} طلب التحاق لسه بانتظار القرار على مقرره. اقبله أو ارفضه الأول.`,
            'teacher_has_requests', counts);
    }
    if (counts.attempts) {
        throw new HttpError(409,
            `فيه ${toAr(counts.attempts)} محاولة مسجّلة على اختبارات مقرره، وحذف المقرر هيشيلها. مينفعش نحذف نتائج طلبة.`,
            'teacher_has_attempts', counts);
    }

    await tx(async (q) => {
        await q('delete from audit_log where actor_id = $1', [teacherId]);
        // Courses first: users.teacher_id is on delete restrict, and everything hanging off the
        // course (quizzes, lessons, enrollments, announcements) goes with it.
        await q('delete from courses where teacher_id = $1', [teacherId]);
        await q('delete from users where id = $1', [teacherId]);
    });
    await audit(user.id, 'teacher_delete', { teacherId, name: target.name });
    return { id: target.id, name: target.name };
}

/* -------------------------------- quizzes ------------------------------- */

export type QuizInput = Quiz & { id: string };

export async function saveQuiz(user: SessionUser, quiz: QuizInput, questions: Question[]) {
    if (user.role !== 'teacher') throw new HttpError(403, 'ده إجراء للمعلم فقط');
    await requireTeacherCourse(user.id, quiz.courseId);

    const title = String(quiz.title || '').trim();
    if (!title) throw new HttpError(400, 'عنوان الاختبار مطلوب');
    if (!questions.length) throw new HttpError(400, 'أضف سؤالاً واحداً على الأقل');
    const passScore = Math.max(1, Math.min(100, Math.round(Number(quiz.passScore) || 0)));
    const timeLimitMin = Math.max(1, Math.min(180, Math.round(Number(quiz.timeLimitMin) || 0)));
    const maxAttempts = Math.max(1, Math.min(20, Math.round(Number(quiz.maxAttempts) || 0)));
    const orderNo = Math.max(1, Math.min(99, Math.round(Number(quiz.orderNo) || 1)));
    // One quiz per unit number: say which quiz already holds it instead of failing on the index.
    const clash = (await query<{ title: string }>(
        'select title from quizzes where course_id = $1 and order_no = $2 and id <> $3',
        [quiz.courseId, orderNo, quiz.id])).rows[0];
    if (clash) throw new HttpError(409, `الوحدة رقم ${orderNo} محجوزة لاختبار «${clash.title}» — اختار ترتيب تاني.`);

    const seen = new Set<string>();
    const cleanQuestions = questions.map((question, index) => {
        const text = String(question.text || '').trim();
        if (!text) throw new HttpError(400, `السؤال ${index + 1}: نص السؤال مطلوب`);
        const options = question.options.map((option) => ({ id: String(option.id), text: String(option.text || '').trim() }))
            .filter((option) => option.text);
        if (options.length < 2) throw new HttpError(400, `السؤال ${index + 1}: لازم اختيارين على الأقل بنص`);
        const correct = options.find((option) => option.id === question.correctOptionId);
        if (!correct) throw new HttpError(400, `السؤال ${index + 1}: حدد الإجابة الصحيحة`);
        const topic = String(question.topic || '').trim();
        if (!topic) throw new HttpError(400, `السؤال ${index + 1}: الموضوع مطلوب`);
        const explanation = String(question.explanation || '').trim();
        if (!explanation) throw new HttpError(400, `السؤال ${index + 1}: التفسير المختصر مطلوب`);
        const id = seen.has(question.id) || !question.id ? newId('qs') : String(question.id);
        seen.add(id);
        return { id, text, options, correctId: correct.id, topic, explanation, lessonId: question.lessonId || null };
    });

    await tx(async (q) => {
        // Keep review of past attempts intact even though the question rows are replaced.
        await q(`update attempts set snapshot = coalesce(snapshot, (
                    select jsonb_build_object('questions', coalesce(jsonb_agg(jsonb_build_object(
                        'id', qq.id, 'quizId', qq.quiz_id, 'lessonId', qq.lesson_id, 'topic', qq.topic,
                        'text', qq.text, 'explanation', qq.explanation, 'correctOptionId', co.id,
                        'options', (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.position)
                                      from options o where o.question_id = qq.id))), '[]'::jsonb))
                      from questions qq left join options co on co.question_id = qq.id and co.is_correct
                     where qq.quiz_id = $1))
                 where quiz_id = $1 and status = 'submitted'`, [quiz.id]);

        await q(`insert into quizzes (id, course_id, order_no, title, pass_score, time_limit_min, max_attempts, published, open_to_all)
                 values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
                 on conflict (id) do update set order_no = excluded.order_no, title = excluded.title,
                   pass_score = excluded.pass_score, time_limit_min = excluded.time_limit_min,
                   max_attempts = excluded.max_attempts, published = excluded.published, open_to_all = excluded.open_to_all`,
            [quiz.id, quiz.courseId, orderNo, title, passScore, timeLimitMin, maxAttempts, Boolean(quiz.published), Boolean(quiz.openToAll)]);

        // The pass mark the teacher just saved is the mark these attempts are judged by,
        // so a change shows up on the student's path instead of leaving a stale verdict.
        await q(`update attempts set passed = (coalesce(score, 0) >= $2)
                 where quiz_id = $1 and status = 'submitted'`, [quiz.id, passScore]);

        await q('delete from quiz_lessons where quiz_id = $1', [quiz.id]);
        for (const lessonId of quiz.lessonIds || []) {
            await q('insert into quiz_lessons (quiz_id, lesson_id) values ($1,$2) on conflict do nothing', [quiz.id, lessonId]);
        }
        await q('delete from questions where quiz_id = $1', [quiz.id]);
        for (const [index, question] of cleanQuestions.entries()) {
            await q('insert into questions (id, quiz_id, position, lesson_id, topic, text, explanation) values ($1,$2,$3,$4,$5,$6,$7)',
                [question.id, quiz.id, index + 1, question.lessonId, question.topic, question.text, question.explanation]);
            for (const [optionIndex, option] of question.options.entries()) {
                await q('insert into options (id, question_id, position, text, is_correct) values ($1,$2,$3,$4,$5)',
                    [option.id, question.id, optionIndex + 1, option.text, option.id === question.correctId]);
            }
        }
    });
    await audit(user.id, 'quiz_save', { quizId: quiz.id, questions: cleanQuestions.length });
}

/**
 * The teacher sets an exam's timing: how many minutes it lasts and, optionally, the window in
 * which students may start it. An empty window means "open whenever the unit order allows",
 * which is how every exam behaved before this existed.
 */
export async function setQuizTiming(
    user: SessionUser,
    quizId: string,
    timing: { timeLimitMin: number; opensAt: string | null; closesAt: string | null }
) {
    if (user.role !== 'teacher') throw new HttpError(403, 'ده إجراء للمعلم فقط');
    const { rows } = await query<{ course_id: string }>('select course_id from quizzes where id = $1', [quizId]);
    if (!rows[0]) throw new HttpError(404, 'الاختبار مش موجود');
    await requireTeacherCourse(user.id, rows[0].course_id);

    const minutes = Number(timing.timeLimitMin);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
        throw new HttpError(422, 'مدة الاختبار لازم تكون من ١ إلى ١٨٠ دقيقة', 'validation', { errors: { timeLimitMin: 'من ١ إلى ١٨٠ دقيقة' } });
    }

    const parse = (value: string | null): Date | null => {
        if (!value) return null;
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    };
    const opens = parse(timing.opensAt);
    const closes = parse(timing.closesAt);
    if (timing.opensAt && !opens) throw new HttpError(422, 'وقت الفتح مش صحيح');
    if (timing.closesAt && !closes) throw new HttpError(422, 'وقت الإغلاق مش صحيح');
    if (opens && closes && closes.getTime() <= opens.getTime()) {
        throw new HttpError(422, 'وقت الإغلاق لازم يكون بعد وقت الفتح', 'validation', { errors: { closesAt: 'لازم يكون بعد وقت الفتح' } });
    }

    await query('update quizzes set time_limit_min = $2, opens_at = $3, closes_at = $4 where id = $1',
        [quizId, minutes, opens, closes]);
    await audit(user.id, 'quiz_timing', { quizId, timeLimitMin: minutes, opensAt: opens?.toISOString() ?? null, closesAt: closes?.toISOString() ?? null });
    return { timeLimitMin: minutes, opensAt: opens?.toISOString() ?? null, closesAt: closes?.toISOString() ?? null };
}

export async function setQuizFlags(user: SessionUser, quizId: string, flags: { published?: boolean; openToAll?: boolean }) {
    if (user.role !== 'teacher') throw new HttpError(403, 'ده إجراء للمعلم فقط');
    const { rows } = await query<{ course_id: string }>('select course_id from quizzes where id = $1', [quizId]);
    if (!rows[0]) throw new HttpError(404, 'الاختبار مش موجود');
    await requireTeacherCourse(user.id, rows[0].course_id);

    if (typeof flags.published === 'boolean') {
        if (flags.published) {
            const count = (await query<{ n: string }>('select count(*) as n from questions where quiz_id = $1', [quizId])).rows[0];
            if (Number(count.n) === 0) throw new HttpError(409, 'مينفعش ننشر اختبار مفيهوش أسئلة');
        }
        await query('update quizzes set published = $2 where id = $1', [quizId, flags.published]);
    }
    if (typeof flags.openToAll === 'boolean') {
        await query('update quizzes set open_to_all = $2 where id = $1', [quizId, flags.openToAll]);
    }
    await audit(user.id, 'quiz_flags', { quizId, ...flags });
}

export async function deleteQuiz(user: SessionUser, quizId: string) {
    if (user.role !== 'teacher') throw new HttpError(403, 'ده إجراء للمعلم فقط');
    const { rows } = await query<{ course_id: string }>('select course_id from quizzes where id = $1', [quizId]);
    if (!rows[0]) throw new HttpError(404, 'الاختبار مش موجود');
    await requireTeacherCourse(user.id, rows[0].course_id);
    await query('delete from quizzes where id = $1', [quizId]);
    await audit(user.id, 'quiz_delete', { quizId });
}

export async function setAttemptOverride(user: SessionUser, studentId: string, quizId: string, maxAttempts: number | null) {
    if (user.role !== 'teacher') throw new HttpError(403, 'ده إجراء للمعلم فقط');
    const { rows } = await query<{ course_id: string }>('select course_id from quizzes where id = $1', [quizId]);
    if (!rows[0]) throw new HttpError(404, 'الاختبار مش موجود');
    await requireTeacherCourse(user.id, rows[0].course_id);

    if (maxAttempts === null) {
        await query('delete from attempt_overrides where student_id = $1 and quiz_id = $2', [studentId, quizId]);
        await audit(user.id, 'override_clear', { studentId, quizId });
        return;
    }
    const value = Math.max(1, Math.min(20, Math.round(Number(maxAttempts))));
    if (!Number.isFinite(value)) throw new HttpError(400, 'عدد المحاولات غير صالح');
    await query(`insert into attempt_overrides (student_id, quiz_id, max_attempts, updated_at)
                 values ($1,$2,$3, now())
                 on conflict (student_id, quiz_id) do update set max_attempts = excluded.max_attempts, updated_at = now()`,
        [studentId, quizId, value]);
    await audit(user.id, 'override_set', { studentId, quizId, maxAttempts: value });
}
