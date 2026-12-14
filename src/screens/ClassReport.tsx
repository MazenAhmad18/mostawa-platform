import React from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import {
    approvedStudents, averageScore, bestScore, classAverageOfAverages, classAverages, classPassRate,
    formatDate, frequentWeakPoints, orderedQuizzes, passedCount, pct, pendingEnrollments, toAr,
} from '../logic';
import { Bar, Icon, Logo } from '../ui';

export function ClassReport() {
    const { state, ready } = useStore();
    const teacher = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل تقرير الفصل…" />;

    if (!teacher || teacher.role !== 'teacher') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">تقرير أداء الفصل للمعلم</h2>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const students = approvedStudents(state);
    const quizzes = orderedQuizzes();
    const pending = pendingEnrollments(state);
    const averages = classAverages(state);
    const classAvg = classAverageOfAverages(state);
    const pass = classPassRate(state);
    const weak = frequentWeakPoints(state, 4);
    const today = new Date().toISOString();
    const reportNo = `CLS-${new Date().getFullYear()}-${String(quizzes.length).padStart(2, '0')}${String(students.length).padStart(2, '0')}`;
    const maxWeak = Math.max(1, ...weak.map((item) => item.count));

    const verdictOf = (avg: number | null) => avg === null ? 'لم يبدأ' : avg >= 85 ? 'متفوق' : avg >= 70 ? 'منتظم' : avg >= 55 ? 'يحتاج متابعة' : 'متعثر';

    return <div className="ms-page">
        <div className="ms-report">
            <div className="ms-report__toolbar">
                <a href="/api/reports/class-pdf" className="ms-btn ms-btn--soft ms-btn--sm" download>
                    <Icon name="file" size={15} /> تصدير PDF
                </a>
                <a href="/api/reports/class-xlsx" className="ms-btn ms-btn--primary ms-btn--sm" download>
                    <Icon name="file" size={15} /> تحميل النتائج Excel
                </a>
                <span className="ms-muted ms-small">ملف Excel فيه كل طالب: محاولاته، متوسطه، الاختبارات اللي اجتازها، ودرجته في كل وحدة.</span>
            </div>
            <header className="ms-report__head">
                <div className="ms-report__brand"><Logo size={34} /><div><strong>مستوى</strong><small>منصة الاختبارات التفاعلية المتتابعة</small></div></div>
                <div className="ms-report__meta">
                    <div>تقرير رقم <b>{reportNo}</b></div>
                    <div>تاريخ الإصدار: {formatDate(today)}</div>
                </div>
            </header>

            <div className="ms-report__title">
                <h1>تقرير أداء الفصل</h1>
                <span className="ms-pill ms-pill--mint">{(state.courses || []).find((item) => item.teacherId === teacher.id)?.name || 'المقرر'}{((state.courses || []).find((item) => item.teacherId === teacher.id)?.name || '').includes(teacher.name) ? '' : ` · ${teacher.name}`}</span>
            </div>

            <section className="ms-report__kpis ms-report__kpis--four">
                <div><span>الطلاب المفعّلون</span><b>{toAr(students.length)}</b></div>
                <div><span>بانتظار الموافقة</span><b className="ms-tone-amber">{toAr(pending.length)}</b></div>
                <div><span>متوسط أداء الفصل</span><b>{classAvg === null ? '—' : pct(classAvg)}</b><Bar value={classAvg ?? 0} /></div>
                <div><span>نسبة الاجتياز</span><b>{pct(pass.rate)}</b></div>
            </section>

            <section className="ms-report__block">
                <h2>مصفوفة الدرجات لكل طالب</h2>
                <div className="ms-table-wrap ms-table-wrap--matrix">
                    <table className="ms-table">
                        <thead><tr>
                            <th>الطالب</th>
                            {quizzes.map((quiz) => <th key={quiz.id} className="ms-matrix-quiz">اختبار {toAr(quiz.orderNo)}</th>)}
                            <th>المتوسط</th><th>التقدير</th><th>مجتاز</th>
                        </tr></thead>
                        <tbody>
                            {!students.length ? <tr><td colSpan={4 + quizzes.length} className="ms-muted">مفيش طلاب مفعّلين في المقرر لسه.</td></tr> : null}
                            {students.map((student) => {
                                const avg = averageScore(state, student.id);
                                return <tr key={student.id}>
                                    <td>{student.name}</td>
                                    {quizzes.map((quiz) => {
                                        const best = bestScore(state, student.id, quiz.id);
                                        return <td key={quiz.id} className={best === null ? 'ms-muted' : best >= quiz.passScore ? 'ms-tone-mint' : 'ms-tone-red'}>
                                            {best === null ? '—' : pct(best)}
                                        </td>;
                                    })}
                                    <td><b>{avg === null ? '—' : pct(avg)}</b></td>
                                    <td>{verdictOf(avg)}</td>
                                    <td>{quizzes.length ? `${toAr(passedCount(state, student.id))} من ${toAr(quizzes.length)}` : '—'}</td>
                                </tr>;
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="ms-report__two ms-report__block">
                <div>
                    <h2>متوسط الفصل لكل اختبار</h2>
                    <div className="ms-chart ms-chart--report">
                        {averages.map(({ quiz, average }) => <div className="ms-chart__col" key={quiz.id}>
                            <span className="ms-chart__value">{average === null ? '—' : pct(average)}</span>
                            <div className="ms-chart__track"><div className="ms-chart__bar" style={{ height: `${Math.max(2, average ?? 0)}%` }} /></div>
                            <span className="ms-chart__label">{quiz.title.replace(/^اختبار الوحدة [٠-٩]+: /, '')}</span>
                        </div>)}
                    </div>
                </div>
                <div>
                    <h2>أكثر نقاط الضعف تكراراً</h2>
                    <div className="ms-weak-list">
                        {weak.map((point) => <div className="ms-weak" key={point.topic}>
                            <div className="ms-weak__row"><span>{point.topic}</span><span className="ms-muted ms-small">{toAr(point.count)} سؤالاً خاطئاً</span></div>
                            <Bar value={(point.count / maxWeak) * 100} />
                        </div>)}
                        {!weak.length ? <div className="ms-empty">لا توجد بيانات كافية.</div> : null}
                    </div>
                </div>
            </section>

            <section className="ms-report__block">
                <h2>خلاصة وتوصيات</h2>
                <p className="ms-report__rec">
                    {weak.length
                        ? `أكثر نقطة تتكرر في الفصل هي «${weak[0].topic}». خصّص جزءاً من الحصة القادمة لمراجعة الدرس المرتبط بها، واطلب من الطلاب الذين لم يجتازوا بعد إعادة المحاولة بعد المراجعة. عدد الطلاب المتفوقين ${toAr(students.filter((student) => (averageScore(state, student.id) ?? 0) >= 85).length)}، ويحتاج ${toAr(students.filter((student) => { const value = averageScore(state, student.id); return value !== null && value < 70; }).length)} طالباً إلى متابعة.`
                        : 'لا توجد بيانات كافية لاستخراج توصية بعد.'}
                </p>
                {pending.length ? <div className="ms-alert ms-alert--amber">
                    <Icon name="clock" size={16} />
                    <span>يوجد {toAr(pending.length)} طلب التحاق بانتظار قرارك، ولن يظهر أصحابها في هذا التقرير قبل الموافقة.</span>
                </div> : null}
            </section>

            <footer className="ms-report__foot">
                <div>توقيع المعلم: {teacher.name} — ______________</div>
                <div>مستوى · صفحة ١ من ١</div>
            </footer>
        </div>
        <div className="ms-report__actions">
            <Link to="/teacher" className="ms-btn ms-btn--soft">رجوع إلى لوحة المعلم</Link>
        </div>
    </div>;
}
