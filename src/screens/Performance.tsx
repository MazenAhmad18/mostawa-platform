'use client';
import React, { useMemo, useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { toAr, pct } from '../logic';
import { buildPerformanceView } from '../../lib/performance';
import { demoView } from '../../lib/performance-demo';
import type { PerfView } from '../../lib/performance';

const YEAR_LABEL: Record<number, string> = { 1: 'السنة الأولى', 2: 'السنة الثانية', 3: 'السنة الثالثة', 4: 'السنة الرابعة' };

export function Performance() {
    const { state, ready } = useStore();
    const [year, setYear] = useState<number | 'unassigned' | null>(null);
    const [demo, setDemo] = useState(false);

    // ?demo=1 swaps the whole data source for a fixed synthetic example. Nothing is fetched,
    // written or mixed with the real figures, and the page says so at the top.
    React.useEffect(() => {
        const read = () => { try { setDemo(new URLSearchParams(window.location.search).get('demo') === '1'); } catch { setDemo(false); } };
        read();
        window.addEventListener('popstate', read);
        return () => window.removeEventListener('popstate', read);
    }, []);
    const [courseId, setCourseId] = useState<string | null>(null);
    const [studentId, setStudentId] = useState<string | null>(null);


    const user = state.users.find((item) => item.id === state.sessionUserId);
    const allowed = user?.role === 'staff' || user?.role === 'admin';

    // The administration role is handed the derived report by the server, so it never holds the
    // account list, the quiz answer keys or individual answers. The system administrator has the
    // whole model, and the same function derives the same numbers from it.
    const view: PerfView = useMemo(() => {
        if (demo) return demoView();
        if (state.staffReport) return state.staffReport;
        return buildPerformanceView(state);
    }, [state, demo]);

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

    // Until the administrator records which year each student belongs to, the dashboard has no
    // year to group by. Rather than showing four empty cards it switches to a single all-students
    // view, so the courses and their results are still readable.
    const yearless = !demo && view.years.every((item) => item.students === 0);
    const activeYear: number | null = year === 'unassigned' ? null
        : typeof year === 'number' ? year
            : yearless ? null : view.years.find((item) => item.students > 0)?.year ?? 1;
    const activeYearLabel = activeYear === null ? 'الطلاب اللي من غير سنة' : YEAR_LABEL[activeYear];
    // Students with no recorded year are shown on their own card, never folded into a year.
    const unassignedStudents = view.students.filter((item) => item.year === null);
    const unassignedAverage = (() => {
        const values = unassignedStudents
            .map((item) => {
                const scored = item.courses.map((course) => course.average).filter((value): value is number => value !== null);
                return scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : null;
            })
            .filter((value): value is number => value !== null);
        return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    })();
    const yearCourses = view.courses.filter((item) => item.year === activeYear);
    const activeCourse = courseId && yearCourses.some((item) => item.courseId === courseId) ? courseId : yearCourses[0]?.courseId;
    const courseRow = activeCourse ? yearCourses.find((item) => item.courseId === activeCourse) || null : null;
    const courseUnits = activeCourse
        ? view.units.filter((item) => item.courseId === activeCourse && item.year === activeYear).sort((a, b) => a.orderNo - b.orderNo)
        : [];
    const courseStudents = activeCourse
        ? view.students.filter((item) => item.year === activeYear && item.courses.some((course) => course.courseId === activeCourse))
        : [];
    const student = studentId ? view.students.find((item) => item.id === studentId) || null : null;
    const hardestForCourse = activeCourse ? view.hardest.filter((item) => item.courseId === activeCourse && item.year === activeYear) : [];

    return <div className="ms-page ms-perf">
        <div className="ms-perf__head">
            <div>
                <div className="ms-perf__eyebrow">لوحة الإدارة · متابعة الأداء</div>
                <h1 className="ms-h2">مستوى المقررات والطلاب</h1>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {user.role === 'admin' ? <Link to="/admin" className="ms-btn ms-btn--outline">الحسابات</Link> : null}
                {demo
                    ? <a href="/performance" className="ms-btn ms-btn--outline">رجوع للبيانات الحقيقية</a>
                    : <a href="/performance?demo=1" className="ms-btn ms-btn--ghost">شوف عرض توضيحي</a>}
            </div>
        </div>

        {demo ? <div className="ms-perf__demo">
            <b>عرض توضيحي — بيانات وهمية</b>
            <span> كل الأسماء والمقررات والاختبارات والدرجات في الصفحة دي مُختلقة للعرض بس. مفيش أي بيانات حقيقية، ومفيش أي حاجة بتتحفظ أو بتتبعت للسيرفر.</span>
        </div> : null}

        <div className="ms-perf__sec">
            <h2>١ · السنة الدراسية</h2>
            <p>اختار سنة تشوف مقرراتها ونتايجها. الأرقام محسوبة من محاولات الطلاب المسلّمة.</p>
            {yearless ? <div className="ms-perf__notice">
                <b>لسه مفيش سنة دراسية متسجّلة لأي طالب.</b> عشان كروت السنين تظهر، سجّل سنة كل طالب من صفحة «الحسابات».
                لحد ما تعمل ده، الصفحة بتعرض مقررات الطلاب ونتايجهم كلهم مع بعض تحت.
            </div> : null}
            <div className="ms-perf__grid">
                {yearless ? null : view.years.map((item) => {
                    const weak = (item.average ?? 0) < 70;
                    return <button key={item.year} type="button"
                        className={'ms-perf__card' + (item.year === activeYear ? ' is-active' : '')}
                        onClick={() => { setYear(item.year); setCourseId(null); setStudentId(null); }}>
                        <div className="ms-perf__label">{YEAR_LABEL[item.year]} · {toAr(item.students)} طالب</div>
                        <div className="ms-perf__big">{item.average === null ? '—' : pct(item.average)}</div>
                        <div className="ms-perf__note">متوسط الدرجات · نسبة اجتياز {item.passRate === null ? '—' : pct(item.passRate)}</div>
                        <div className={'ms-perf__bar' + (weak ? ' is-weak' : '')}><i style={{ width: Math.max(2, Math.min(100, item.average ?? 0)) + '%' }} /></div>
                    </button>;
                })}
                {view.unassigned > 0 ? <button type="button"
                    className={'ms-perf__card' + (activeYear === null ? ' is-active' : '')}
                    onClick={() => { setYear('unassigned'); setCourseId(null); setStudentId(null); }}>
                    <div className="ms-perf__label">من غير سنة دراسية · {toAr(view.unassigned)} طالب</div>
                    <div className="ms-perf__big">{unassignedAverage === null ? '—' : pct(unassignedAverage)}</div>
                    <div className="ms-perf__note">متوسط الدرجات · مش محسوبين في أي سنة</div>
                </button> : null}
            </div>
            {view.unassigned > 0 && !yearless ? <p className="ms-muted ms-small" style={{ marginTop: 10 }}>
                {toAr(view.unassigned)} طالب لسه من غير سنة دراسية، بيتعرضوا في كارت لوحدهم ومش داخلين في حساب أي سنة.
            </p> : null}
        </div>

        <div className="ms-perf__sec">
            <h2>٢ · المقرر</h2>
            <p>{activeYear === null ? 'مقررات الطلاب اللي من غير سنة' : 'مقررات ' + activeYearLabel} — متوسط كل مقرر ونسبة اجتيازه.</p>
            {yearCourses.length === 0 ? <div className="ms-empty">مفيش مقررات مسجّلة للسنة دي لحد الآن.</div> : <>
                <div className="ms-perf__grid">
                    {yearCourses.map((item) => (
                        <button key={item.courseId} type="button"
                            className={'ms-perf__card' + (item.courseId === activeCourse ? ' is-active' : '')}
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
                                {courseUnits.map((unit) => <tr key={unit.quizId}>
                                    <td>الوحدة {toAr(unit.orderNo)} · {unit.title}</td>
                                    <td>{unit.average === null ? '—' : pct(unit.average)}</td>
                                    <td>{unit.passRate === null ? '—' : pct(unit.passRate)}</td>
                                </tr>)}
                                {courseUnits.length === 0 ? <tr><td colSpan={3} className="ms-muted">مفيش اختبارات في المقرر ده.</td></tr> : null}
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
                                const row = item.courses.find((course) => course.courseId === activeCourse);
                                const avg = row ? row.average : null;
                                const tone = avg === null ? 'warn' : avg >= 80 ? 'ok' : avg >= 65 ? 'warn' : 'bad';
                                return <tr key={item.id} onClick={() => setStudentId(item.id)} style={{ cursor: 'pointer' }}>
                                    <td>{item.name}</td>
                                    <td>{item.studentNo || '—'}</td>
                                    <td>{avg === null ? '—' : pct(avg)}</td>
                                    <td>{toAr(row ? row.passed : 0)} من {toAr(row ? row.total : 0)}</td>
                                    <td><span className={'ms-perf__pill ' + tone}>{avg === null ? 'لم يبدأ' : avg >= 80 ? 'متفوق' : avg >= 65 ? 'منتظم' : 'يحتاج متابعة'}</span></td>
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
            <p>{student ? 'نتيجة ' + student.name + ' في كل مقرراته.' : 'اختار طالب من جدول المقرر فوق عشان تشوف نتيجته.'}</p>
            {student ? <div className="ms-card">
                <table className="ms-perf__table">
                    <thead><tr><th>المقرر</th><th>متوسط الدرجة</th><th>الاختبارات المجتازة</th></tr></thead>
                    <tbody>
                        {student.courses.map((course) => <tr key={course.courseId}>
                            <td>{course.courseName}</td>
                            <td>{course.average === null ? '—' : pct(course.average)}</td>
                            <td>{toAr(course.passed)} من {toAr(course.total)}</td>
                        </tr>)}
                        {student.courses.length === 0 ? <tr><td colSpan={3} className="ms-muted">الطالب مش مسجّل في أي مقرر.</td></tr> : null}
                    </tbody>
                </table>
            </div> : null}
        </div>
    </div>;
}
