// Verifies a running deployment (preview or local) before anyone is pointed at it.
// Usage: BASE='https://preview-url' node scripts/preview-check.mjs
const BASE = process.env.BASE || 'http://127.0.0.1:3100';
const PASSWORD = process.env.DEMO_PASSWORD || 'mostawa2026';

const login = async (role, email) => {
    const res = await fetch(`${BASE}/api/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password: PASSWORD, role }),
    });
    const cookie = (res.headers.getSetCookie?.() || []).map((value) => value.split(';')[0]).join('; ');
    return { status: res.status, cookie };
};
const boot = async (cookie) => (await (await fetch(`${BASE}/api/bootstrap`, { headers: { cookie } })).json()).state;
const attempt = async (path, cookie) => {
    const res = await fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: '{}' });
    return res.status;
};

const checks = [];
const record = (name, pass, detail) => checks.push({ name, pass, detail });

// A preview URL must refuse a stranger. Vercel previews are publicly reachable unless the project
// has protection turned on, so this is checked, not assumed: with EXPECT_PROTECTED=1 the probe has
// to come back 401/403, and a 200 fails the run.
const anonymous = await fetch(BASE, { redirect: 'manual' });
if (process.env.EXPECT_PROTECTED === '1') {
    record('preview refuses an anonymous visitor', anonymous.status === 401 || anonymous.status === 403, anonymous.status);
} else {
    console.log(`info: anonymous request to ${BASE} returned ${anonymous.status} (set EXPECT_PROTECTED=1 to require a refusal)`);
}

const staff = await login('staff', 'staff@example.test');
record('staff can sign in', staff.status === 200, staff.status);
const staffState = await boot(staff.cookie);
record('staff sees the whole catalogue', (staffState?.users?.length ?? 0) > 3, staffState?.users?.length);
record('staff cannot create accounts', (await attempt('/api/admin/accounts', staff.cookie)) === 403, 'expected 403');

const teacher = await login('teacher', 'teacher@example.test');
record('teacher can sign in', teacher.status === 200, teacher.status);
const teacherState = await boot(teacher.cookie);
record('teacher sees only his class', (teacherState?.users?.length ?? 99) < (staffState?.users?.length ?? 0), teacherState?.users?.length);

const student = await login('student', 'student01@example.test');
record('student can sign in', student.status === 200, student.status);
const studentState = await boot(student.cookie);
record('student sees only himself and his teacher', (studentState?.users?.length ?? 99) <= 2, studentState?.users?.length);

for (const check of checks) console.log(`${check.pass ? 'PASS' : 'FAIL'}  ${check.name}  (${check.detail})`);
const failed = checks.filter((check) => !check.pass).length;
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
