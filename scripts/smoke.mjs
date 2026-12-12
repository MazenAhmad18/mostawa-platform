// End-to-end check of the server-side rules against a running instance.
// usage: BASE=http://127.0.0.1:3000 node scripts/smoke.mjs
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
const fresh = new Client();

console.log('public surface');
{
    const state = await anon.bootstrap();
    check('anon sees the five published quizzes', state.quizzes.length === 5, `got ${state.quizzes.length}`);
    check('anon sees no accounts', state.users.length === 0);
    check('anon never receives a correct answer', state.questions.every((question) => !question.correctOptionId && !question.explanation));
    const page = await fetch(BASE + '/');
    const html = await page.text();
    check('landing page renders', page.status === 200 && html.includes('مستوى'));
}

console.log('authentication');
{
    const bad = await teacher.login('mosad@std.asu.edu.eg', 'wrong-password', 'teacher');
    check('wrong password is refused', bad.status === 401);
    const wrongRole = await teacher.login('mosad@std.asu.edu.eg', 'mostawa2026', 'student');
    check('teacher cannot sign in through the student tab', wrongRole.status === 401);
    const ok = await teacher.login('mosad@std.asu.edu.eg', 'mostawa2026', 'teacher');
    check('teacher signs in', ok.status === 200 && ok.data.user.id === 'u-teacher');
    const pending = await anon.login('nourhan.hassan@std.asu.edu.eg', 'mostawa2026', 'student');
    check('pending student is blocked with a pending status', pending.status === 403 && pending.data.status === 'pending');
    const s = await student.login('mazen.ahmad@std.asu.edu.eg', 'mostawa2026', 'student');
    check('student signs in', s.status === 200);
}

console.log('what each role may read');
{
    const teacherState = await teacher.bootstrap();
    const studentState = await student.bootstrap();
    check('teacher sees every account', teacherState.users.length === 11, `got ${teacherState.users.length}`);
    check('student sees only themself and the teacher', studentState.users.length === 2, `got ${studentState.users.length}`);
    check('student never sees other students attempts', studentState.attempts.every((attempt) => attempt.studentId === 'u-mazen'));
    const locked = studentState.questions.filter((question) => question.quizId === 'q4');
    check('answers of an unattempted quiz stay hidden', locked.every((question) => !question.correctOptionId && !question.explanation));
    const reviewed = studentState.questions.filter((question) => question.quizId === 'q1');
    check('answers of a submitted quiz are revealed for review', reviewed.every((question) => question.correctOptionId));
    check('password hashes never leave the server', studentState.users.every((user) => !user.password));
}

console.log('attempt rules');
{
    const started = await student.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q3' } });
    check('a failed quiz with attempts left can be started', started.status === 200, JSON.stringify(started.data));

    let state = await student.bootstrap();
    const active = state.activeAttempt;
    check('the open attempt is served from the database', active && active.quizId === 'q3');
    const questions = state.questions.filter((question) => question.quizId === 'q3');
    const first = questions[0];

    const answer = await student.call('/api/attempts/answer', { method: 'POST', body: { questionId: first.id, optionId: first.options[0].id } });
    check('an answer is accepted once', answer.status === 200 && typeof answer.data.correct === 'boolean');
    check('the answer response reveals the correct option', Boolean(answer.data.correctOptionId));

    const again = await student.call('/api/attempts/answer', { method: 'POST', body: { questionId: first.id, optionId: first.options[0].id } });
    check('the same answer cannot be changed', again.status === 409);

    const foreign = await student.call('/api/attempts/answer', { method: 'POST', body: { questionId: questions[1].id, optionId: first.options[0].id } });
    check('an option from another question is refused', foreign.status === 400);

    const locked = await student.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q4' } });
    check('a locked quiz cannot be started', locked.status === 409);

    const submitted = await student.call('/api/attempts/submit', { method: 'POST', body: {} });
    check('submitting closes the attempt', submitted.status === 200 && typeof submitted.data.score === 'number');
    const doubleSubmit = await student.call('/api/attempts/submit', { method: 'POST', body: {} });
    check('an attempt cannot be submitted twice', doubleSubmit.status === 409);

    const exhausted = await student.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q3' } });
    check('the general attempt limit is enforced', exhausted.status === 409);

    const override = await teacher.call('/api/overrides', { method: 'POST', body: { studentId: 'u-mazen', quizId: 'q3', maxAttempts: 4 } });
    check('a teacher can raise one student limit', override.status === 200);
    const afterOverride = await student.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q3' } });
    check('the per-student override unlocks the next attempt', afterOverride.status === 200);
    await teacher.call('/api/overrides', { method: 'POST', body: { studentId: 'u-mazen', quizId: 'q3', maxAttempts: null } });
}

console.log('authority');
{
    const asStudent = await student.call('/api/quizzes/flags', { method: 'POST', body: { quizId: 'q1', published: false } });
    check('a student cannot unpublish a quiz', asStudent.status === 403);
    const decide = await student.call('/api/enrollments/decide', { method: 'POST', body: { enrollmentId: 'e-u-omar', action: 'approve' } });
    check('a student cannot approve enrolments', decide.status === 403);
    const anonWrite = await anon.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1' } });
    check('an anonymous visitor cannot start an attempt', anonWrite.status === 401);
}

console.log('registration, approval and scoring');
{
    const email = `smoke.${Date.now()}@std.asu.edu.eg`;
    const studentNo = String(Date.now()).slice(-8);
    const created = await fresh.call('/api/auth/register', { method: 'POST', body: { name: 'طالب اختبار', email, password: 'mostawa2026', studentNo, phone: '01000000000' } });
    check('registration creates a pending account', created.status === 200, JSON.stringify(created.data));
    const blocked = await fresh.login(email, 'mostawa2026', 'student');
    check('the new account cannot sign in before approval', blocked.status === 403 && blocked.data.status === 'pending');

    const teacherState = await teacher.bootstrap();
    const request = teacherState.enrollments.find((enrollment) => enrollment.studentId === created.data.id);
    check('the request reaches the teacher queue', Boolean(request) && request.status === 'pending');

    const approved = await teacher.call('/api/enrollments/decide', { method: 'POST', body: { enrollmentId: request.id, action: 'approve' } });
    check('the teacher approves the request', approved.status === 200);
    const signedIn = await fresh.login(email, 'mostawa2026', 'student');
    check('the approved account can sign in', signedIn.status === 200);

    const started = await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q1' } });
    check('a new student starts at the first quiz', started.status === 200, JSON.stringify(started.data));

    // Answer every question correctly using the teacher's copy of the answers.
    const teacherState2 = await teacher.bootstrap();
    const questions = teacherState2.questions.filter((question) => question.quizId === 'q1');
    for (const question of questions) {
        await fresh.call('/api/attempts/answer', { method: 'POST', body: { questionId: question.id, optionId: question.correctOptionId } });
    }
    const result = await fresh.call('/api/attempts/submit', { method: 'POST', body: {} });
    check('the server scores a perfect attempt at 100', result.status === 200 && result.data.score === 100 && result.data.passed === true, JSON.stringify(result.data));

    const after = await fresh.bootstrap();
    check('the passed quiz is marked passed', after.attempts.some((attempt) => attempt.quizId === 'q1' && attempt.passed));
    check('the next quiz unlocks after a pass', (await fresh.call('/api/attempts/start', { method: 'POST', body: { quizId: 'q2' } })).status === 200);

    const changed = await fresh.call('/api/auth/password', { method: 'POST', body: { current: 'mostawa2026', next: 'newpass1234' } });
    check('a student can change their password', changed.status === 200);
    const oldPassword = await new Client().login(email, 'mostawa2026', 'student');
    const newPassword = await new Client().login(email, 'newpass1234', 'student');
    check('the old password stops working', oldPassword.status === 401);
    check('the new password works', newPassword.status === 200);
}

console.log(`\n${passed} checks passed, ${failures.length} failed`);
if (failures.length) { failures.forEach((failure) => console.log(' - ' + failure)); process.exit(1); }
