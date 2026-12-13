import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import {
    orderedQuizzes,
    approvedStudents, averageScore, bestScore, classAverageOfAverages, classAverages, classPassRate,
    currentUnit, formatDate, frequentWeakPoints, pendingEnrollments, pct, quizById, studentWeakPoints, toAr,
} from '../logic';
import { Avatar, Bar, Icon, Metric, Pill, SectionHead } from '../ui';
import { TeacherAnnouncements } from './Announcements';

const filters = [
    { key: 'all', label: 'الكل' },
    { key: 'good', label: 'متفوق' },
    { key: 'ok', label: 'منتظم' },
    { key: 'warn', label: 'يحتاج متابعة' },
    { key: 'bad', label: 'متعثر' },
] as const;

export function TeacherHome() {
    const { state, selectStudent, ready } = useStore();
    const [filter, setFilter] = useState<(typeof filters)[number]['key']>('all');
    const teacher = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل لوحة المعلم…" />;

    if (!teacher || teacher.role !== 'teacher') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كمعلم</h2>
            <p className="ms-muted">لوحة المعلم بتظهر بعد تسجيل الدخول بحساب معلم.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const quizzes = orderedQuizzes();
    const students = approvedStudents(state);
    const pending = pendingEnrollments(state);
    const classAvg = classAverageOfAverages(state);
    const pass = classPassRate(state);
    const averages = classAverages(state);
    const weak = frequentWeakPoints(state, 3);
    const maxWeak = Math.max(1, ...weak.map((item) => item.count));

    const rows = students.map((student) => {
        const avg = averageScore(state, student.id);
        const verdict = avg === null ? { label: 'لم يبدأ', tone: 'ok' as const } : avg >= 85 ? { label: 'متفوق', tone: 'good' as const } : avg >= 70 ? { label: 'منتظم', tone: 'ok' as const } : avg >= 55 ? { label: 'يحتاج متابعة', tone: 'warn' as const } : { label: 'متعثر', tone: 'bad' as const };
        const points = studentWeakPoints(state, student.id);
        return { student, avg, verdict, topWeak: points[0]?.topic || '—' };
    }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));

    const visible = filter === 'all' ? rows : rows.filter((row) => row.verdict.tone === filter);

    // Every attempt a student submits lands in the same store, so the teacher view shows it right away.
    const recentAttempts = state.attempts
        .filter((attempt) => attempt.status === 'submitted')
        .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''))
        .slice(0, 6)
        .map((attempt) => ({
            attempt,
            student: state.users.find((user) => user.id === attempt.studentId),
            quiz: quizById(attempt.quizId),
        }))
        .filter((row) => row.student && row.quiz);

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة تحكم المعلم · مقرر تحليل وتصميم نظم المعلومات"
            title="أداء الطلاب"
            aside={<div className="ms-head-actions">
                <Link to="/teacher/students/requests" className="ms-btn ms-btn--primary ms-btn--sm">
                    <Icon name="users" size={15} /> طلبات التسجيل ({toAr(pending.length)})
                </Link>
                <Link to="/teacher/report" className="ms-btn ms-btn--outline ms-btn--sm">
                    <Icon name="file" size={15} /> تقرير أداء الفصل
                </Link>
            </div>}
        />

        <div className="ms-metrics">
            <Metric icon="users" label="طلاب مُفعّلون" value={toAr(students.length)} sub={`${toAr(students.length)} من المجموعة`} />
            <Metric icon="clock" label="بانتظار الموافقة" value={toAr(pending.length)} sub="طلبات جديدة تحتاج قرارك" />
            <Metric icon="trend" label="متوسط أداء الفصل" value={classAvg === null ? '—' : pct(classAvg)} sub="متوسط درجات كل طالب">
                <Bar value={classAvg ?? 0} />
            </Metric>
            {!quizzes.length
                ? <Metric icon="target" label="نسبة الاجتياز" value="—" sub="مفيش اختبارات منشورة لسه" />
                : !pass.total
                    ? <Metric icon="target" label="نسبة الاجتياز" value="—" sub="مفيش طلاب مفعّلين لسه" />
                    : <Metric icon="target" label="نسبة الاجتياز" value={pct(pass.rate)} sub={`${toAr(pass.passed)} من ${toAr(pass.total)} أتمّوا المقرر`} />}
        </div>

        <div className="ms-split ms-split--teacher">
            <section className="ms-card ms-card--students">
                <div className="ms-card__head ms-card__head--wrap">
                    <div>
                        <h2 className="ms-h2">متابعة الطلاب</h2>
                        <div className="ms-muted ms-small">اضغط على أي طالب لعرض درجاته ومحاولاته ونقاط ضعفه</div>
                    </div>
                    <div className="ms-chips ms-chips--filter">
                        {filters.map((item) => <button type="button" key={item.key}
                            className={`ms-filter ${filter === item.key ? 'is-active' : ''}`} onClick={() => setFilter(item.key)}>
                            {item.label}
                        </button>)}
                    </div>
                </div>
                <div className="ms-table-wrap">
                    <table className="ms-table ms-table--students">
                        <thead><tr><th>الطالب</th><th>الوحدة الحالية</th><th>الدرجة</th><th>الحالة</th><th>أهم نقطة ضعف</th></tr></thead>
                        <tbody>
                            {visible.map((row) => <tr key={row.student.id}>
                                <td>
                                    <Link to="/teacher/student" className="ms-student-cell" onClick={() => selectStudent(row.student.id)}>
                                        <Avatar name={row.student.name} photo={row.student.photo} size={34} />
                                        <span>
                                            <b>{row.student.name}</b>
                                            <small dir="ltr">{row.student.email}</small>
                                        </span>
                                    </Link>
                                </td>
                                <td>الوحدة {toAr(currentUnit(state, row.student.id))}</td>
                                <td>{row.avg === null ? '—' : pct(row.avg)}</td>
                                <td><Pill tone={row.verdict.tone === 'good' ? 'good' : row.verdict.tone === 'ok' ? 'mint' : row.verdict.tone === 'warn' ? 'amber' : 'red'}>{row.verdict.label}</Pill></td>
                                <td className="ms-muted">{row.topWeak}</td>
                            </tr>)}
                            {!visible.length ? <tr><td colSpan={5} className="ms-muted">مفيش طلاب في التصفية دي.</td></tr> : null}
                        </tbody>
                    </table>
                </div>
            </section>

            <aside className="ms-side">
                <TeacherAnnouncements />

                <div className="ms-card">
                    <h2 className="ms-h2">متوسط درجات كل اختبار</h2>
                    <div className="ms-muted ms-small">متوسط المحاولات المسلّمة في كل اختبار لوحده — مش متوسط الفصل اللي فوق</div>
                    <div className="ms-chart">
                        {averages.map(({ quiz, average }) => <div className="ms-chart__col" key={quiz.id}>
                            <span className="ms-chart__value">{average === null ? '—' : pct(average)}</span>
                            <div className="ms-chart__track"><div className="ms-chart__bar" style={{ height: `${Math.max(2, average ?? 0)}%` }} /></div>
                            <span className="ms-chart__label"><span>اختبار</span><span>{toAr(quiz.orderNo)}</span></span>
                        </div>)}
                    </div>
                    <div className="ms-chart__axis">الاختبارات من ١ إلى {toAr(averages.length)}</div>
                </div>

                <div className="ms-card">
                    <h2 className="ms-h2">أكثر نقاط الضعف تكراراً</h2>
                    <div className="ms-weak-list">
                        {weak.map((point) => <div className="ms-weak" key={point.topic}>
                            <div className="ms-weak__row"><span>{point.topic}</span><span className="ms-muted ms-small">{toAr(point.count)} سؤالاً</span></div>
                            <Bar value={(point.count / maxWeak) * 100} />
                        </div>)}
                        {!weak.length ? <div className="ms-empty">لا توجد بيانات كافية بعد.</div> : null}
                    </div>
                    <Link to="/teacher/report" className="ms-btn ms-btn--soft ms-btn--block">عرض تقرير أداء الفصل</Link>
                </div>

                <div className="ms-card">
                    <div className="ms-card__head">
                        <h2 className="ms-h2">محاولات حديثة</h2>
                        <span className="ms-muted ms-small">تتحدّث مع كل اختبار يسلّمه الطالب</span>
                    </div>
                    <div className="ms-attempt-list">
                        {recentAttempts.map(({ attempt, student, quiz }) => <div className="ms-attempt" key={attempt.id}>
                            <span className={`ms-attempt__dot ${attempt.passed ? 'is-pass' : 'is-fail'}`} />
                            <div className="ms-attempt__body">
                                <b>{student!.name}</b>
                                <small>{quiz!.title.replace(/^اختبار الوحدة [٠-٩]+: /, '')} · {formatDate(attempt.submittedAt || attempt.startedAt)}</small>
                            </div>
                            <Pill tone={attempt.passed ? 'good' : 'red'}>{pct(attempt.score)}</Pill>
                        </div>)}
                        {!recentAttempts.length ? <div className="ms-empty">لسه مفيش محاولات مسلّمة. أول ما طالب يسلّم اختبار هتلاقيه هنا.</div> : null}
                    </div>
                </div>
            </aside>
        </div>
    </div>;
}
