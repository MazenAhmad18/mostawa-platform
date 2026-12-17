'use client';
import React, { useMemo, useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { toAr, pct } from '../logic';

const YEAR_LABEL: Record<number, string> = { 1: 'السنة الأولى', 2: 'السنة الثانية', 3: 'السنة الثالثة', 4: 'السنة الرابعة' };

type CourseResult = { courseId: string; name: string; teacher: string; students: number; attempted: number; average: number | null; passRate: number | null };

/** Mean of the numbers, or null when there is nothing to average. */
function mean(values: number[]): number | null {
    if (!values.length) return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function Performance() {
    const { state, ready } = useStore();
    const [year, setYear] = useState<number | null>(null);
    const [courseId, setCourseId] = useState<string | null>(null);
    const [studentId, setStudentId] = useState<string | null>(null);

    const user = state.users.find((item) => item.id === state.sessionUserId);
    const allowed = user?.role === 'staff' || user?.role === 'admin';

    const data = useMemo(() => {
        const students = state.users.filter((item) => item.role === 'student' && item.status === 'active');
        const byId = new Map(state.users.map((item) => [item.id, item]));
        const approved = state.enrollments.filter((item) => item.status === 'approved');
        const courses = state.courses || [];
        const quizzesByCourse = new Map<string, typeof state.quizzes>();
        for (const quiz of state.quizzes) {
            const list = quizzesByCourse.get(quiz.courseId) || [];
            list.push(quiz);
            quizzesByCourse.set(quiz.courseId, list);
        }
        const submitted = state.attempts.filter((attempt) => attempt.submittedAt);

        // Best score a student reached on one quiz, which is what the teacher's report shows.
        const best = new Map<string, number>();
        for (const attempt of submitted) {
            const key = `${attempt.studentId}|${attempt.quizId}`;
            best.set(key, Math.max(best.get(key) ?? 0, attempt.score));
        }
        const studentQuizzes = (id: string) => Array.from(best.keys()).filter((key) => key.startsWith(`${id}|`));
        const studentAverage = (id: string) => mean(studentQuizzes(id).map((key) => best.get(key) ?? 0));
        const studentPassed = (id: string) => state.attempts.some((attempt) => attempt.studentId === id && attempt.passed);

        const courseOf = (id: string) => courses.find((course) => course.id === id);

        // A course can be taught to more than one year. When a year is selected every number on the
        // course card and its student table is scoped to that year's students, so a year card that
        // says two students can never open a course claiming five.
        const courseResult = (courseIdValue: string, onlyYear?: number | null): CourseResult => {
            const course = courseOf(courseIdValue);
            const enrolled = approved
                .filter((item) => item.courseId === courseIdValue)
                .map((item) => item.studentId)
                .filter((id) => !onlyYear || (byId.get(id)?.academicYear ?? 0) === onlyYear);
            const quizIds = new Set((quizzesByCourse.get(courseIdValue) || []).map((quiz) => quiz.id));
            const averages: number[] = [];
            let attempted = 0;
            for (const id of enrolled) {
                const scores = Array.from(best.entries())
                    .filter(([key]) => key.startsWith(`${id}|`) && quizIds.has(key.split('|')[1]))
                    .map(([, value]) => value);
                if (scores.length) { attempted += 1; averages.push(scores.reduce((a, b) => a + b, 0) / scores.length); }
            }
            const passing = enrolled.filter((id) => state.attempts.some((attempt) =>
                attempt.studentId === id && attempt.passed && quizIds.has(attempt.quizId))).length;
            return {
                courseId: courseIdValue,
                name: course?.name || 'مقرر',
                teacher: byId.get(course?.teacherId || '')?.name || '',
                students: enrolled.length,
                attempted,
                average: mean(averages),
                passRate: attempted ? (passing / attempted) * 100 : null,
            };
        };

        const years = [1, 2, 3, 4].map((value) => {
            const group = students.filter((item) => (item.academicYear ?? 0) === value);
            const averages = group.map((item) => studentAverage(item.id)).filter((value2): value2 is number => value2 !== null);
            const attempted = group.filter((item) => studentQuizzes(item.id).length).length;
            const passing = group.filter((item) => studentPassed(item.id)).length;
            return {
                year: value,
                students: group.length,
                average: mean(averages),
                passRate: attempted ? (passing / attempted) * 100 : null,
                courseIds: Array.from(new Set(approved.filter((item) => group.some((student) => student.id === item.studentId)).map((item) => item.courseId))),
            };
        });
        const unassigned = students.filter((item) => !item.academicYear);

        // Which questions the cohort answered wrong most often, with the unit they came from.
        const questionStats = new Map<string, { text: string; topic: string; unit: string; wrong: number; total: number }>();
        for (const attempt of submitted) {
            const quiz = state.quizzes.find((item) => item.id === attempt.quizId);
            for (const answer of attempt.answers || []) {
                if (!answer.questionId) continue;
                const entry = questionStats.get(answer.questionId) || {
                    text: answer.questionText || 'سؤال', topic: answer.topic || '', unit: quiz ? `الوحدة ${toAr(quiz.orderNo)}` : '', wrong: 0, total: 0,
                };
                entry.total += 1;
                if (!answer.correct) entry.wrong += 1;
                questionStats.set(answer.questionId, entry);
            }
        }
        const hardest = Array.from(questionStats.values())
            .filter((item) => item.total >= 1)
            .map((item) => ({ ...item, rate: (item.wrong / item.total) * 100 }))
            .sort((a, b) => b.rate - a.rate)
            .slice(0, 3);

        const attemptsPassed = (id: string, quizIds: Set<string>) =>
            state.attempts.filter((attempt) => attempt.studentId === id && attempt.passed && quizIds.has(attempt.quizId)).length;

        return { students, approved, courses, quizzesByCourse, best, studentAverage, studentPassed, courseResult, years, unassigned, hardest, byId, submitted, attemptsPassed };
    }, [state]);

    if (!ready) return <div className="ms-page"><div className="ms-card"><p className="ms-muted">جارٍ التحميل…</p></div></div>;

    if (!user) {
        return <div className="ms-page"><div className="ms-card ms-card--center">
            <h1 className="ms-h2">متابعة الأداء للإدارة</h1>
            <p className="ms-muted">سجّل دخولك بحساب إدارة عشان تشوف مستوى السنين والمقررات والطلاب.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }
    if (!allowed) {
        return <div className="ms-page"><div className="ms-card ms-card--center">
            <h1 className="ms-h2">الصفحة دي للإدارة</h1>
            <p className="ms-muted">حسابك حساب {user.role === 'teacher' ? 'معلم' : 'طالب'}، ومتابعة الأداء بتفتح لحساب الإدارة بس.</p>
            <Link to={user.role === 'teacher' ? '/teacher' : '/student'} className="ms-btn ms-btn--primary">رجوع للوحتك</Link>
        </div></div>;
    }

    const activeYear = year ?? data.years.find((item) => item.students > 0)?.year ?? 1;
    const yearCourses = (data.years.find((item) => item.year === activeYear)?.courseIds || []).map((id) => data.courseResult(id, activeYear));
    const activeCourse = courseId && yearCourses.some((item) => item.courseId === courseId) ? courseId : yearCourses[0]?.courseId;
    const courseRow = activeCourse ? data.courseResult(activeCourse, activeYear) : null;
    const courseQuizzes = activeCourse ? (data.quizzesByCourse.get(activeCourse) || []) : [];
    const courseStudents = activeCourse
        ? data.approved
            .filter((item) => item.courseId === activeCourse)
            .map((item) => data.byId.get(item.studentId))
            .filter((item) => item && (item.academicYear ?? 0) === activeYear)
        : [];
    const student = studentId ? data.byId.get(studentId) : null;

    const hardestForCourse = activeCourse ? data.hardest.filter((item) =>
        courseQuizzes.some((quiz) => item.unit === `الوحدة ${toAr(quiz.orderNo)}`)) : [];

    return <div className="ms-page ms-perf">
        <style>{`
            .ms-perf{padding-bottom:40px}
            .ms-perf__head{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px}
            .ms-perf__eyebrow{color:var(--muted);font-size:12.5px}
            .ms-perf__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
            .ms-perf__card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px;cursor:pointer;text-align:right;font-family:inherit;color:inherit}
            .ms-perf__card.is-active{border-color:rgba(67,192,175,.55);box-shadow:0 0 0 1px rgba(67,192,175,.25) inset}
            .ms-perf__label{color:var(--muted);font-size:12.5px}
            .ms-perf__big{font-size:26px;font-weight:800;margin-top:8px}
            .ms-perf__note{color:var(--muted);font-size:11.5px;margin-top:4px}
            .ms-perf__bar{height:7px;border-radius:99px;background:rgba(255,255,255,.08);margin-top:10px;overflow:hidden}
            .ms-perf__bar i{display:block;height:100%;background:var(--mint);border-radius:99px}
            .ms-perf__bar.is-weak i{background:var(--amber)}
            .ms-perf__sec{margin-top:26px}
            .ms-perf__sec h2{font-size:19px;font-weight:800;margin-bottom:4px}
            .ms-perf__sec p{color:var(--muted);font-size:12.5px;margin-bottom:14px}
            .ms-perf__table{width:100%;border-collapse:collapse;font-size:13.5px}
            .ms-perf__table th{text-align:right;color:var(--muted);font-size:12px;font-weight:600;padding:0 0 9px}
            .ms-perf__table td{padding:10px 0;border-top:1px solid var(--line)}
            .ms-perf__pill{display:inline-block;border-radius:99px;padding:3px 10px;font-size:11.5px;font-weight:700}
            .ms-perf__pill.ok{background:var(--mint-soft);color:var(--mint)}
            .ms-perf__pill.warn{background:var(--amber-soft);color:var(--amber)}
            .ms-perf__pill.bad{background:var(--red-soft);color:var(--red)}
            .ms-perf__two{display:grid;grid-template-columns:1.5fr 1fr;gap:12px}
            @media (max-width:760px){.ms-perf__two{grid-template-columns:1fr}}
            .ms-perf__q{border:1px solid var(--line);border-radius:12px;padding:11px 13px;margin-bottom:9px;background:var(--panel)}
            .ms-perf__q b{color:var(--red)}
            .ms-perf__q p{font-size:13px;line-height:1.6;margin:0}
            .ms-perf__q small{color:var(--muted);font-size:11.5px;display:block;margin-top:5px}
        `}</style>

        <div className="ms-perf__head">
            <div>
                <div className="ms-perf__eyebrow">لوحة الإدارة · متابعة الأداء</div>
                <h1 className="ms-h2">مستوى المقررات والطلاب</h1>
            </div>
            {user.role === 'admin' ? <Link to="/admin" className="ms-btn ms-btn--outline">الحسابات</Link> : null}
        </div>

        <div className="ms-perf__sec">
            <h2>١ · السنة الدراسية</h2>
            <p>اختار سنة تشوف مقرراتها ونتايجها. الأرقام محسوبة من محاولات الطلاب المسلّمة.</p>
            <div className="ms-perf__grid">
                {data.years.map((item) => {
                    const weak = (item.average ?? 0) < 70;
                    return <button key={item.year} type="button"
                        className={`ms-perf__card${item.year === activeYear ? ' is-active' : ''}`}
                        onClick={() => { setYear(item.year); setCourseId(null); setStudentId(null); }}>
                        <div className="ms-perf__label">{YEAR_LABEL[item.year]} · {toAr(item.students)} طالب</div>
                        <div className="ms-perf__big">{item.average === null ? '—' : pct(item.average)}</div>
                        <div className="ms-perf__note">متوسط الدرجات · نسبة اجتياز {item.passRate === null ? '—' : pct(item.passRate)}</div>
                        <div className={`ms-perf__bar${weak ? ' is-weak' : ''}`}><i style={{ width: `${Math.max(2, Math.min(100, item.average ?? 0))}%` }} /></div>
                    </button>;
                })}
            </div>
            {data.unassigned.length ? <p className="ms-muted ms-small" style={{ marginTop: 10 }}>
                {toAr(data.unassigned.length)} طالب لسه من غير سنة دراسية، مش داخلين في المقارنة فوق.
            </p> : null}
        </div>

        <div className="ms-perf__sec">
            <h2>٢ · المقرر</h2>
            <p>مقررات {YEAR_LABEL[activeYear]} — متوسط كل مقرر ونسبة اجتيازه.</p>
            {yearCourses.length === 0 ? <div className="ms-empty">مفيش مقررات مسجّلة للسنة دي لحد الآن.</div> : <>
                <div className="ms-perf__grid">
                    {yearCourses.map((item) => (
                        <button key={item.courseId} type="button"
                            className={`ms-perf__card${item.courseId === activeCourse ? ' is-active' : ''}`}
                            onClick={() => { setCourseId(item.courseId); setStudentId(null); }}>
                            <div className="ms-perf__label">{item.name}</div>
                            <div className="ms-perf__big">{item.average === null ? '—' : pct(item.average)}</div>
                            <div className="ms-perf__note">{toAr(item.students)} طالب · اجتياز {item.passRate === null ? '—' : pct(item.passRate)} · {item.teacher}</div>
                        </button>
                    ))}
                </div>

                {courseRow ? <div className="ms-perf__two" style={{ marginTop: 14 }}>
                    <div className="ms-card">
                        <h3 className="ms-h2" style={{ fontSize: 16 }}>مستوى الوحدات</h3>
                        <table className="ms-perf__table">
                            <thead><tr><th>الوحدة</th><th>متوسط الدرجة</th><th>الاجتياز</th></tr></thead>
                            <tbody>
                                {courseQuizzes.sort((a, b) => a.orderNo - b.orderNo).map((quiz) => {
                                    const scores = Array.from(data.best.entries())
                                        .filter(([key]) => key.endsWith(`|${quiz.id}`))
                                        .map(([, value]) => value);
                                    const avg = mean(scores);
                                    const pass = scores.filter((value) => value >= quiz.passScore).length;
                                    return <tr key={quiz.id}>
                                        <td>الوحدة {toAr(quiz.orderNo)} · {quiz.title}</td>
                                        <td>{avg === null ? '—' : pct(avg)}</td>
                                        <td>{scores.length ? pct((pass / scores.length) * 100) : '—'}</td>
                                    </tr>;
                                })}
                                {courseQuizzes.length === 0 ? <tr><td colSpan={3} className="ms-muted">مفيش اختبارات في المقرر ده.</td></tr> : null}
                            </tbody>
                        </table>
                    </div>
                    <div className="ms-card">
                        <h3 className="ms-h2" style={{ fontSize: 16 }}>أصعب الأسئلة</h3>
                        {hardestForCourse.length === 0 ? <p className="ms-muted ms-small">مفيش بيانات كفاية لحد الآن.</p> :
                            hardestForCourse.map((item) => <div key={item.text} className="ms-perf__q">
                                <p><b>{pct(item.rate)}</b> — {item.text}</p>
                                <small>{item.unit} · {item.topic} · {toAr(item.total)} إجابة</small>
                            </div>)}
                    </div>
                </div> : null}

                <div className="ms-card" style={{ marginTop: 14 }}>
                    <h3 className="ms-h2" style={{ fontSize: 16 }}>طلاب المقرر</h3>
                    <p className="ms-muted ms-small">اضغط على طالب تشوف نتيجته في كل مقرراته.</p>
                    <table className="ms-perf__table">
                        <thead><tr><th>الطالب</th><th>الرقم الجامعي</th><th>متوسطه في المقرر</th><th>الاختبارات المجتازة</th><th>الحالة</th></tr></thead>
                        <tbody>
                            {courseStudents.map((item) => {
                                if (!item) return null;
                                const quizIds = new Set(courseQuizzes.map((quiz) => quiz.id));
                                const scores = Array.from(data.best.entries())
                                    .filter(([key]) => key.startsWith(`${item.id}|`) && quizIds.has(key.split('|')[1]))
                                    .map(([, value]) => value);
                                const passed = data.attemptsPassed(item.id, quizIds);
                                const avg = mean(scores);
                                const tone = avg === null ? 'warn' : avg >= 80 ? 'ok' : avg >= 65 ? 'warn' : 'bad';
                                return <tr key={item.id} onClick={() => setStudentId(item.id)} style={{ cursor: 'pointer' }}>
                                    <td>{item.name}</td>
                                    <td>{item.studentNo || '—'}</td>
                                    <td>{avg === null ? '—' : pct(avg)}</td>
                                    <td>{toAr(passed)} من {toAr(quizIds.size)}</td>
                                    <td><span className={`ms-perf__pill ${tone}`}>{avg === null ? 'لم يبدأ' : avg >= 80 ? 'متفوق' : avg >= 65 ? 'منتظم' : 'يحتاج متابعة'}</span></td>
                                </tr>;
                            })}
                            {courseStudents.length === 0 ? <tr><td colSpan={5} className="ms-muted">مفيش طلاب مسجّلين في المقرر.</td></tr> : null}
                        </tbody>
                    </table>
                </div>
            </>}
        </div>

        <div className="ms-perf__sec">
            <h2>٣ · الطالب</h2>
            <p>{student ? `نتيجة ${student.name} في كل مقرراته.` : 'اختار طالب من جدول المقرر فوق عشان تشوف نتيجته.'}</p>
            {student ? <div className="ms-card">
                <table className="ms-perf__table">
                    <thead><tr><th>المقرر</th><th>متوسط الدرجة</th><th>الاختبارات المجتازة</th></tr></thead>
                    <tbody>
                        {data.approved.filter((item) => item.studentId === student.id).map((enrollment) => {
                            const course = data.courses.find((item) => item.id === enrollment.courseId);
                            const quizIds = new Set((data.quizzesByCourse.get(enrollment.courseId) || []).map((quiz) => quiz.id));
                            const scores = Array.from(data.best.entries())
                                .filter(([key]) => key.startsWith(`${student.id}|`) && quizIds.has(key.split('|')[1]))
                                .map(([, value]) => value);
                            const passed = data.attemptsPassed(student.id, quizIds);
                            return <tr key={enrollment.id}>
                                <td>{course?.name || 'مقرر'}</td>
                                <td>{mean(scores) === null ? '—' : pct(mean(scores) as number)}</td>
                                <td>{toAr(passed)} من {toAr(quizIds.size)}</td>
                            </tr>;
                        })}
                    </tbody>
                </table>
            </div> : null}
        </div>
    </div>;
}
