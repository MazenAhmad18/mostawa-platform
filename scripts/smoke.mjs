// End-to-end check of the server-side rules against a running instance.
// usage: BASE=http://127.0.0.1:3000 node scripts/smoke.mjs
//
// The suite runs against a freshly seeded database (npm run db:seed). It creates the one system
// administrator, then every teacher, student and administration account it needs through the
// admin API — the only path that creates accounts now — and it tests the rules on those accounts
// instead of on the seeded demo ones, so the checks do not depend on how far the demo data got.
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
let passed = 0;
const failures = [];

function check(name, condition, detail = '') {
    if (condition) { passed += 1; console.log(`  ok   ${name}`); }
    else { failures.push(`${name} ${detail}`); console.log(`  FAIL ${name} ${detail}`); }
}

class Client {
    constructor() { this.cookie = ''; }
    async call(path, { method = 'GET', body } = {}) {
        const response = await fetch(BASE + path, {
            method,
            headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        const setCookie = response.headers.get('set-cookie');
        if (setCookie) this.cookie = setCookie.split(';')[0];
        const data = await response.json().catch(() => ({}));
        return { status: response.status, data };
    }
    async bootstrap() { return (await this.call('/api/bootstrap')).data.state; }
    async login(email, password, role) { return this.call('/api/auth/login', { method: 'POST', body: { email, password, role } }); }
}

const anon = new Client();
const teacher = new Client();
const student = new Client();
const admin = new Client();
const fresh = new Client();
const stamp = Date.now();
const password = 'mostawa2026';
// The seeded demo accounts use visibly fictional identities (example.test mail).
const DEMO_TEACHER = 'teacher@example.test';
const DEMO_STUDENT = 'student01@example.test';   // u-mazen, active
const DEMO_PENDING = 'student06@example.test';   // u-nourhan, waiting for a decision

console.log('public surface');
{
    const state = await anon.bootstrap();
    check('anon sees the five published quizzes', state.quizzes.length === 5, `got ${state.quizzes.length}`);
    check('anon sees no accounts', state.users.length === 0);
    check('anon never receives a correct answer', state.questions.every((question) => !question.correctOptionId && !question.explanation));
    const page = await fetch(BASE + '/');
    const html = await page.text();
    check('landing page renders', page.status === 200 && html.includes('مستوى'));

    const signup = await anon.call('/api/auth/register', { method: 'POST', body: { name: 'طالب اختبار', email: `smoke.${stamp}@std.asu.edu.eg`, password, studentNo: String(stamp).slice(-8) } });
    check('self-registration is closed', signup.status === 403, JSON.stringify(signup.data));

    const setup = await anon.call('/api/admin/setup');
    check('a seeded database still has no system administrator', setup.data.needsSetup === true);
}

console.log('authentication');
{
    const bad = await teacher.login(DEMO_TEACHER, 'wrong-password', 'teacher');
    check('wrong password is refused', bad.status === 401);
    const wrongRole = await teacher.login(DEMO_TEACHER, password, 'student');
    check('teacher cannot sign in through the student tab', wrongRole.status === 401);
    const ok = await teacher.login(DEMO_TEACHER, password, 'teacher');
    check('teacher signs in', ok.status === 200 && ok.data.user.id === 'u-teacher');
    const pending = await anon.login(DEMO_PENDING, password, 'student');
    check('pending student is blocked with a pending status', pending.status === 403 && pending.data.status === 'pending');
    const s = await student.login(DEMO_STUDENT, password, 'student');
    check('student signs in', s.status === 200);
}

console.log('what each role may read');
{
    const teacherState = await teacher.bootstrap();
    const studentState = await student.bootstrap();
    check('teacher sees their own class only', teacherState.users.length >= 2 && teacherState.users.length < 12, `got ${teacherState.users.length}`);
    check('the teacher is in their own view', teacherState.users.some((user) => user.id === 'u-teacher'));
    check('student sees only themself and the teacher', studentState.users.length === 2, `got ${studentState.users.length}`);
    check('student never sees other students attempts', studentState.attempts.every((attempt) => attempt.studentId === 'u-mazen'));
    check('password hashes never leave the server', studentState.users.every((user) => !user.password) && teacherState.users.every((user) => !user.password));
}

console.log('system administrator creates the accounts');
{
    const first = await admin.call('/api/admin/setup', { method: 'POST', body: { name: 'مسؤول النظام', email: `admin.${stamp}@mostawa.test`, password: 'Admin12345' } });
    check('the first system administrator is created', first.status === 200, JSON.stringify(first.data));
    const again = await admin.call('/api/admin/setup', { method: 'POST', body: { name: 'مسؤول تاني', email: `second.${stamp}@mostawa.test`, password: 'Admin12345' } });
    check('a second system administrator is refused', again.status === 409);
    check('setup reports no work left', (await anon.call('/api/admin/setup')).data.needsSetup === false);

    const teacherEmail = `teacher.${stamp}@mostawa.test`;
    const madeTeacher = await admin.call('/api/admin/accounts', { method: 'POST', body: { role: 'teacher', name: 'معلم اختبار', email: teacherEmail, password, title: 'مدرس', department: 'اختبار' } });
    check('the admin creates a teacher account', madeTeacher.status === 200 && madeTeacher.data.account.role === 'teacher', JSON.stringify(madeTeacher.data));
    const teacherId = madeTeacher.data.account?.id;

    const adminState = await admin.bootstrap();
    const teacherCourse = (adminState.courses || []).find((course) => course.teacherId === teacherId);
    check('a new teacher comes with a course of their own', Boolean(teacherCourse));

    const staff = await admin.call('/api/admin/accounts', { method: 'POST', body: { role: 'staff', name: 'إدارة اختبار', email: `staff.${stamp}@mostawa.test`, password } });
    check('an administration account needs no academic year', staff.status === 200 && staff.data.account.role === 'staff', JSON.stringify(staff.data));

    const duplicate = await admin.call('/api/admin/accounts', { method: 'POST', body: { role: 'teacher', name: 'معلم مكرر', email: teacherEmail, password } });
    check('a duplicate email is refused', duplicate.status === 422, JSON.stringify(duplicate.data));

    const badNumber = await admin.call('/api/admin/accounts', { method: 'POST', body: { role: 'student', name: 'طالب برقم غلط', email: `badno.${stamp}@mostawa.test`, password, studentNo: '12' } });
    check('a university number outside 5-8 digits is refused', badNumber.status === 422, JSON.stringify(badNumber.data));

    const badYear = await admin.call('/api/admin/accounts', { method: 'POST', body: { role: 'student', name: 'طالب بسنة غلط', email: `badyear.${stamp}@mostawa.test`, password, studentNo: String(stamp).slice(-7), academicYear: 9 } });
    check('an academic year outside 1-4 is refused', badYear.status === 422, JSON.stringify(badYear.data));

    const studentEmail = `learner.${stamp}@mostawa.test`;
    const madeStudent = await admin.call('/api/admin/accounts', { method: 'POST', body: { role: 'student', name: 'طالب اختبار', email: studentEmail, password, studentNo: String(stamp).slice(-8), group: 'اختبار', academicYear: 3, teacherId: 'u-teacher' } });
    check('the admin creates a student account in a teacher class', madeStudent.status === 200 && madeStudent.data.account.role === 'student', JSON.stringify(madeStudent.data));

    const asStaff = new Client();
    const staffIn = await asStaff.login(`staff.${stamp}@mostawa.test`, password, 'staff');
    check('the administration account signs in', staffIn.status === 200);
    const staffWrite = await asStaff.call('/api/admin/accounts', { method: 'POST', body: { role: 'teacher', name: 'معلم من الإدارة', email: `nope.${stamp}@mostawa.test`, password } });
    check('the administration role cannot create accounts', staffWrite.status === 403);
    const staffAdminPage = await asStaff.call('/api/bootstrap');
    check('the administration role reads the performance dashboard data', Array.isArray(staffAdminPage.data.state.courses));

    const teacherWrite = await teacher.call('/api/admin/accounts', { method: 'POST', body: { role: 'student', name: 'طالب من المعلم', email: `nope2.${stamp}@mostawa.test`, password, studentNo: '1234567' } });
    check('a teacher cannot create accounts', teacherWrite.status === 403);
    const studentWrite = await student.call('/api/admin/accounts', { method: 'POST', body: { role: 'student', name: 'طالب من طالب', email: `nope3.${stamp}@mostawa.test`, password, studentNo: '1234568' } });
    check('a student cannot create accounts', studentWrite.status === 403);

    const year = await admin.call('/api/admin/accounts/update', { method: 'POST', body: { accountId: madeStudent.data.account?.id, academicYear: 2 } });
    check('the admin sets a student academic year', year.status === 200 && year.data.account?.academicYear === 2, JSON.stringify(year.data));
    const badYearEdit = await admin.call('/api/admin/accounts/update', { method: 'POST', body: { accountId: madeStudent.data.account?.id, academicYear: 7 } });
    check('an invalid academic year is refused on edit', badYearEdit.status === 422);

    const signedIn = await fresh.login(studentEmail, password, 'student');
    check('the new student signs in', signedIn.status === 200);
}

console.log('enrolment decisions belong to the administrator');
{
    const adminState = await admin.bootstrap();
    const waiting = (adminState.enrollments || []).find((enrollment) => enrollment.status === 'pending');
    check('a seeded request is waiting for a decision', Boolean(waiting));
    const teacherState = await teacher.bootstrap();
    check('the teacher no longer sees the request queue', !(teacherState.enrollments || []).some((enrollment) => enrollment.status === 'pending'));
    const byTeacher = await teacher.call('/api/enrollments/decide', { method: 'POST', body: { enrollmentId: waiting?.id, action: 'approve' } });
    check('a teacher can no longer approve a request', byTeacher.status === 403);
    const byStudent = await student.call('/api/enrollments/decide', { method: 'POST', body: { enrollmentId: waiting?.id, action: 'approve' } });
    check('a student cannot approve a request', byStudent.status === 403);
    const byAdmin = await admin.call('/api/enrollments/decide', { method: 'POST', body: { enrollmentId: waiting?.id, action: 'approve' } });
    check('the administrator approves the request', byAdmin.status === 200, JSON.stringify(byAdmin.data));
    const approvedEmail = (await admin.bootstrap()).users.find((user) => user.id === waiting?.studentId)?.email;
    const approved = await new Client().login(approvedEmail, password, 'student');
    check('the approved student can sign in', approved.status === 200, `status ${approved.status}`);
}

console.log('attempt rules');
{
    const locked = await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q3' } });
    check('a locked quiz cannot be started', locked.status === 409, JSON.stringify(locked.data));

    const started = await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1' } });
    check('the first quiz can be started', started.status === 200, JSON.stringify(started.data));

    let state = await fresh.bootstrap();
    const active = state.activeAttempt;
    check('the open attempt is served from the database', active && active.quizId === 'q1');
    const questions = state.questions.filter((question) => question.quizId === 'q1');
    const first = questions[0];

    const answer = await fresh.call('/api/attempts/answer', { method: 'POST', body: { questionId: first.id, optionId: first.options[0].id } });
    check('an answer is accepted once', answer.status === 200 && typeof answer.data.correct === 'boolean');
    check('the answer response reveals the correct option', Boolean(answer.data.correctOptionId));

    const again = await fresh.call('/api/attempts/answer', { method: 'POST', body: { questionId: first.id, optionId: first.options[0].id } });
    check('the same answer cannot be changed', again.status === 409);

    const foreign = await fresh.call('/api/attempts/answer', { method: 'POST', body: { questionId: questions[1].id, optionId: first.options[0].id } });
    check('an option from another question is refused', foreign.status === 400);

    const submitted = await fresh.call('/api/attempts/submit', { method: 'POST', body: {} });
    check('submitting closes the attempt', submitted.status === 200 && typeof submitted.data.score === 'number');
    const doubleSubmit = await fresh.call('/api/attempts/submit', { method: 'POST', body: {} });
    check('an attempt cannot be submitted twice', doubleSubmit.status === 409);

    // The «إعادة بدء المحاولة من الأول» button asks the server to restart. Without that flag the
    // server hands the open attempt back untouched, so the button only looked like it restarted.
    const restarted = await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1', restart: true } });
    check('restarting opens a new attempt', restarted.status === 200, JSON.stringify(restarted.data));
    check('the restarted attempt is a new one', Boolean(restarted.data.attemptId) && restarted.data.attemptId !== started.data.attemptId, `${restarted.data.attemptId} vs ${started.data.attemptId}`);
    const afterRestart = (await fresh.bootstrap()).activeAttempt;
    check('the restarted attempt starts with no answers', Object.keys(afterRestart?.answers || {}).length === 0, JSON.stringify(afterRestart?.answers));

    // q1 allows three attempts: spend the two that are left on failing submissions.
    for (let left = 0; left < 2; left += 1) {
        const next = await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1' } });
        if (next.status !== 200) break;
        await fresh.call('/api/attempts/submit', { method: 'POST', body: {} });
    }
    const exhausted = await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1' } });
    check('the general attempt limit is enforced', exhausted.status === 409, JSON.stringify(exhausted.data));

    const learnerId = (await fresh.bootstrap()).sessionUserId;
    const ownOverride = await teacher.call('/api/overrides', { method: 'POST', body: { studentId: learnerId, quizId: 'q1', maxAttempts: 4 } });
    check('a teacher can raise one student limit', ownOverride.status === 200, JSON.stringify(ownOverride.data));
    const afterOverride = await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1' } });
    check('the per-student override unlocks the next attempt', afterOverride.status === 200, JSON.stringify(afterOverride.data));

    // Answer every question correctly using the teacher's copy of the answers.
    const teacherState = await teacher.bootstrap();
    for (const question of teacherState.questions.filter((item) => item.quizId === 'q1')) {
        await fresh.call('/api/attempts/answer', { method: 'POST', body: { questionId: question.id, optionId: question.correctOptionId } });
    }
    const perfect = await fresh.call('/api/attempts/submit', { method: 'POST', body: {} });
    check('the server scores a perfect attempt at 100', perfect.status === 200 && perfect.data.score === 100 && perfect.data.passed === true, JSON.stringify(perfect.data));

    const after = await fresh.bootstrap();
    check('the passed quiz is marked passed', after.attempts.some((attempt) => attempt.quizId === 'q1' && attempt.passed));
    check('the next quiz unlocks after a pass', (await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q2' } })).status === 200);

}

console.log('authority');
{
    const asStudent = await fresh.call('/api/quizzes/flags', { method: 'POST', body: { quizId: 'q1', published: false } });
    check('a student cannot unpublish a quiz', asStudent.status === 403);
    const teacherDelete = await teacher.call('/api/students/delete', { method: 'POST', body: { studentId: 'u-mazen' } });
    check('a teacher can no longer delete a student', teacherDelete.status === 403);
    const teacherReset = await teacher.call('/api/students/reset-password', { method: 'POST', body: { studentId: 'u-mazen' } });
    check('a teacher can no longer reset a password', teacherReset.status === 403);
    const adminReset = await admin.call('/api/students/reset-password', { method: 'POST', body: { studentId: 'u-mazen' } });
    check('the administrator resets a password to a temporary one', adminReset.status === 200 && typeof adminReset.data.password === 'string');
    const anonWrite = await anon.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1' } });
    check('an anonymous visitor cannot start an attempt', anonWrite.status === 401);
}

console.log('password changes');
{
    const me = await fresh.bootstrap();
    const myEmail = me.users.find((user) => user.id === me.sessionUserId)?.email;

    // The first change on an account the admin provisioned is forced: the temporary password the
    // admin typed must be replaced, so the server does not ask for it again.
    const forced = await fresh.call('/api/auth/password', { method: 'POST', body: { current: '', next: 'newpass1234' } });
    check('the first change on a provisioned account is accepted', forced.status === 200, JSON.stringify(forced.data));

    const wrong = await fresh.call('/api/auth/password', { method: 'POST', body: { current: 'not-the-password', next: 'thirdpass123' } });
    check('the current password has to be right afterwards', wrong.status === 400, JSON.stringify(wrong.data));
    const changed = await fresh.call('/api/auth/password', { method: 'POST', body: { current: 'newpass1234', next: 'thirdpass123' } });
    check('a student can change their own password', changed.status === 200, JSON.stringify(changed.data));

    const oldPassword = await new Client().login(myEmail, 'newpass1234', 'student');
    const newPassword = await new Client().login(myEmail, 'thirdpass123', 'student');
    check('the previous password stops working', oldPassword.status === 401);
    check('the new password works', newPassword.status === 200);
}

console.log(`\n${passed} checks passed, ${failures.length} failed`);
if (failures.length) { failures.forEach((failure) => console.log(' - ' + failure)); process.exit(1); }
