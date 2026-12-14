// Local end-to-end check of the system-admin role against a running server.
const BASE = process.env.BASE || 'http://127.0.0.1:3100';
let pass = 0, fail = 0;
const ok = (name, condition, extra = '') => {
    if (condition) { pass++; console.log(`  ok   ${name}`); }
    else { fail++; console.log(`  FAIL ${name} ${extra}`); }
};

function session() {
    let cookie = '';
    return async function call(path, body, method) {
        const response = await fetch(BASE + path, {
            method: method || (body === undefined ? 'GET' : 'POST'),
            headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(cookie ? { cookie } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body),
            redirect: 'manual',
        });
        const set = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
        for (const line of set) {
            const pair = line.split(';')[0];
            if (pair.startsWith('mostawa_session=')) cookie = pair;
        }
        const text = await response.text();
        let data = null;
        try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 200) }; }
        return { status: response.status, data };
    };
}

const admin = session();
const teacher = session();
const newTeacher = session();
const anon = session();

console.log('first-run setup');
const needs = await anon('/api/admin/setup');
ok('setup reports it is needed', needs.status === 200 && needs.data.needsSetup === true, JSON.stringify(needs.data));
const made = await admin('/api/admin/setup', { name: 'مسؤول النظام', email: 'admin@mostawa.app', password: 'Admin12345' });
ok('admin account created and signed in', made.status === 200 && made.data.ok === true, JSON.stringify(made.data));
const again = await anon('/api/admin/setup', { name: 'حد تاني', email: 'second@mostawa.app', password: 'Admin12345' });
ok('a second admin is refused', again.status === 409, JSON.stringify(again.data));

console.log('the public teacher list');
const publicTeachers = await anon('/api/teachers');
ok('teachers are listed for the picker', publicTeachers.status === 200 && publicTeachers.data.teachers.length === 1, JSON.stringify(publicTeachers.data));
ok('the picker carries no email', publicTeachers.data.teachers.every((item) => item.email === undefined));
const mosadId = publicTeachers.data.teachers[0].id;

console.log('admin sees accounts only');
const adminState = (await admin('/api/bootstrap')).data.state;
ok('admin sees every account', adminState.users.length >= 12, `users=${adminState.users.length}`);
ok('admin sees no quizzes', adminState.quizzes.length === 0, `quizzes=${adminState.quizzes.length}`);
ok('admin sees no attempts or grades', adminState.attempts.length === 0, `attempts=${adminState.attempts.length}`);
ok('admin sees the courses', (adminState.courses || []).length >= 1);

console.log('admin creates a teacher (with its own course) and a student');
const teacherMade = await admin('/api/admin/accounts', { role: 'teacher', name: 'سامي فؤاد', email: 'samy@std.asu.edu.eg', password: 'Teach12345', title: 'مدرس مساعد', department: 'نظم المعلومات' });
ok('teacher account created', teacherMade.status === 200 && teacherMade.data.ok, JSON.stringify(teacherMade.data));
const teacherId = teacherMade.data.account?.id;
const afterTeacher = (await admin('/api/bootstrap')).data.state;
ok('the new teacher got a course', (afterTeacher.courses || []).filter((course) => course.teacherId === teacherId).length === 1);
const studentMade = await admin('/api/admin/accounts', { role: 'student', name: 'هبة محمد', email: 'heba@std.asu.edu.eg', password: 'Stud12345', studentNo: '202499', group: 'مجموعة ٣', teacherId: mosadId });
ok('student account created', studentMade.status === 200 && studentMade.data.ok, JSON.stringify(studentMade.data));
const studentId = studentMade.data.account?.id;
const dupEmail = await admin('/api/admin/accounts', { role: 'student', name: 'هبة تاني', email: 'heba@std.asu.edu.eg', password: 'Stud12345', studentNo: '202498' });
ok('a duplicate email is refused', dupEmail.status === 422, JSON.stringify(dupEmail.data));
const dupNo = await admin('/api/admin/accounts', { role: 'student', name: 'هبة تالتة', email: 'heba3@std.asu.edu.eg', password: 'Stud12345', studentNo: '202499' });
ok('a duplicate university id is refused', dupEmail.status === 422 && dupNo.status === 422, JSON.stringify(dupNo.data));

console.log('student self-registration with a teacher choice');
const noTeacher = await anon('/api/auth/register', { name: 'طالب جديد', email: 'new1@std.asu.edu.eg', password: 'Test12345', studentNo: '202496' });
ok('a registration with no teacher is refused', noTeacher.status === 422, JSON.stringify(noTeacher.data));
const reg = await anon('/api/auth/register', { name: 'طالب جديد', email: 'new1@std.asu.edu.eg', password: 'Test12345', studentNo: '202496', teacherId: mosadId });
ok('a registration with a teacher is accepted', reg.status === 200 && reg.data.ok, JSON.stringify(reg.data));
const pendingLogin = await session()('/api/auth/login', { email: 'new1@std.asu.edu.eg', password: 'Test12345', role: 'student' });
ok('the new account waits for approval', pendingLogin.status === 403 && pendingLogin.data.status === 'pending', JSON.stringify(pendingLogin.data));
const adminPending = (await admin('/api/bootstrap')).data.state;
const newStudent = adminPending.users.find((user) => user.email === 'new1@std.asu.edu.eg');
const pendingRow = adminPending.enrollments.find((item) => item.status === 'pending' && item.studentId === newStudent.id);
ok('the request lands with the admin', Boolean(pendingRow), JSON.stringify(adminPending.enrollments));
const approved = await admin('/api/enrollments/decide', { enrollmentId: pendingRow.id, action: 'approve' });
ok('the admin approves it', approved.status === 200, JSON.stringify(approved.data));
const approvedLogin = await session()('/api/auth/login', { email: 'new1@std.asu.edu.eg', password: 'Test12345', role: 'student' });
ok('the approved student can sign in', approvedLogin.status === 200, JSON.stringify(approvedLogin.data));

console.log('the professor is a normal teacher');
const tLogin = await teacher('/api/auth/login', { email: 'mosad@std.asu.edu.eg', password: 'mostawa2026', role: 'teacher' });
ok('teacher signs in', tLogin.status === 200 && tLogin.data.ok, JSON.stringify(tLogin.data));
const teacherState = (await teacher('/api/bootstrap')).data.state;
const teacherNames = teacherState.users.map((user) => user.name);
ok('teacher sees only their own course students', !teacherNames.includes('سامي فؤاد'), teacherNames.join(', '));
ok('the approved student is in their list', teacherNames.includes('طالب جديد'), teacherNames.join(', '));
ok('a pending student is not in the teacher payload', !teacherNames.includes('نورهان حسن'), teacherNames.join(', '));
ok('teacher sees quizzes of their course', teacherState.quizzes.length > 0, `quizzes=${teacherState.quizzes.length}`);
const tDelete = await teacher('/api/students/delete', { studentId });
ok('teacher cannot delete a student', tDelete.status === 403, JSON.stringify(tDelete.data));
const tDecide = await teacher('/api/enrollments/decide', { enrollmentId: pendingRow.id, action: 'approve' });
ok('teacher cannot accept a student', tDecide.status === 403, JSON.stringify(tDecide.data));
const tCreate = await teacher('/api/admin/accounts', { role: 'student', name: 'طالب من المعلم', email: 'x@std.asu.edu.eg', password: 'Test12345', studentNo: '202495' });
ok('teacher cannot create accounts', tCreate.status === 403, JSON.stringify(tCreate.data));
const tDeactivate = await teacher('/api/admin/accounts/status', { accountId: studentId, active: false });
ok('teacher cannot deactivate an account', tDeactivate.status === 403, JSON.stringify(tDeactivate.data));
const tReset = await teacher('/api/students/reset-password', { studentId });
ok('teacher cannot reset a password', tReset.status === 403, JSON.stringify(tReset.data));
const tMove = await teacher('/api/admin/students/move', { studentId, teacherId });
ok('teacher cannot move a student', tMove.status === 403, JSON.stringify(tMove.data));
const tNumber = await teacher('/api/students/update', { studentId, studentNo: '123456' });
ok('teacher cannot edit the university number', tNumber.status === 403, JSON.stringify(tNumber.data));

console.log('admin moves a student to the other teacher');
const moved = await admin('/api/admin/students/move', { studentId, teacherId });
ok('admin moves the student', moved.status === 200 && moved.data.changed === true, JSON.stringify(moved.data));
const afterMove = (await teacher('/api/bootstrap')).data.state;
ok('the old teacher lost the student', !afterMove.users.some((user) => user.id === studentId));
const ntLogin = await newTeacher('/api/auth/login', { email: 'samy@std.asu.edu.eg', password: 'Teach12345', role: 'teacher' });
ok('the new teacher signs in', ntLogin.status === 200, JSON.stringify(ntLogin.data));
const ntState = (await newTeacher('/api/bootstrap')).data.state;
ok('the new teacher gained the student', ntState.users.some((user) => user.id === studentId), JSON.stringify(ntState.users.map((u) => u.name)));
ok('the new teacher sees no other course quizzes', ntState.quizzes.length === 0, `quizzes=${ntState.quizzes.length}`);

console.log('deactivate and reactivate');
const off = await admin('/api/admin/accounts/status', { accountId: teacherId, active: false });
ok('admin deactivates the teacher', off.status === 200 && off.data.status === 'inactive', JSON.stringify(off.data));
const blocked = await session()('/api/auth/login', { email: 'samy@std.asu.edu.eg', password: 'Teach12345', role: 'teacher' });
ok('a stopped account cannot sign in', blocked.status === 403, JSON.stringify(blocked.data));
const kicked = await newTeacher('/api/bootstrap');
ok('the stopped account loses its session', kicked.data.state.sessionUserId === null);
const on = await admin('/api/admin/accounts/status', { accountId: teacherId, active: true });
ok('admin reactivates the teacher', on.status === 200 && on.data.status === 'active', JSON.stringify(on.data));
const back = await session()('/api/auth/login', { email: 'samy@std.asu.edu.eg', password: 'Teach12345', role: 'teacher' });
ok('the account works again', back.status === 200, JSON.stringify(back.data));

console.log('admin password reset');
const reset = await admin('/api/students/reset-password', { studentId: teacherId });
ok('admin resets a teacher password', reset.status === 200 && !!reset.data.password, JSON.stringify(reset.data));
const withTemp = await session()('/api/auth/login', { email: 'samy@std.asu.edu.eg', password: reset.data.password, role: 'teacher' });
ok('the temporary password works', withTemp.status === 200, JSON.stringify(withTemp.data));
const selfReset = await admin('/api/students/reset-password', { studentId: (await admin('/api/bootstrap')).data.state.users.find((u) => u.role === 'admin').id });
ok('the admin password cannot be reset from the accounts screen', selfReset.status === 403, JSON.stringify(selfReset.data));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
