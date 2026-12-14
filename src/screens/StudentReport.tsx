import React from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import {
    attemptWeakPoints, averageScore, bestScore, formatDate, lessonById, orderedQuizzes, passedCount, pct,
    progressPercent, quizQuestions, studentAttempts, studentWeakPoints, toAr,
    myCourse,
} from '../logic';
import { Bar, Icon, Logo, Pill } from '../ui';

export function StudentReport() {
    const { state, ready } = useStore();
    const student = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل تقرير التقدم…" />;

    if (!student || student.role !== 'student') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">تقرير التقدم يحتاج حساب طالب</h2>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const quizzes = orderedQuizzes();
    const attempts = studentAttempts(state, student.id);
    const average = averageScore(state, student.id);
    const weak = studentWeakPoints(state, student.id).slice(0, 3);
    const passed = passedCount(state, student.id);
    const teacher = state.users.find((user) => user.role === 'teacher');
    const today = new Date().toISOString();
    const reportNo = `RPT-${new Date().getFullYear()}-${String(student.studentNo || '').slice(-3) || '000'}`;

    return <div className="ms-page">
        <div className="ms-report">
            <header className="ms-report__head">
                <div className="ms-report__brand"><Logo size={34} /><div><strong>مستوى</strong><small>منصة الاختبارات التفاعلية المتتابعة</small></div></div>
                <div className="ms-report__meta">
                    <div>تقرير رقم <b>{reportNo}</b></div>
                    <div>تاريخ الإصدار: {formatDate(today)}</div>
                </div>
            </header>

            <div className="ms-report__title">
                <h1>تقرير تقدم الطالب</h1>
                <Pill tone="mint" icon="file">{myCourse(state)?.name || 'المقرر'}{(() => { const teacher = state.users.find((u) => u.role === 'teacher')?.name || ''; return teacher && !(myCourse(state)?.name || '').includes(teacher) ? ` — ${teacher}` : ''; })()}</Pill>
            </div>

            <section className="ms-report__grid">
                <div className="ms-report__facts">
                    <div><span>اسم الطالب</span><b>{student.name}</b></div>
                    <div><span>الرقم الجامعي</span><b dir="ltr">{student.studentNo}</b></div>
                    <div><span>البريد الإلكتروني</span><b dir="ltr">{student.email}</b></div>
                    <div><span>المقرر والمجموعة</span><b>{myCourse(state)?.name || 'المقرر'}</b></div>
                </div>
                <div className="ms-report__kpis">
                    <div><span>نسبة التقدم</span><b>{pct(progressPercent(state, student.id))}</b><Bar value={progressPercent(state, student.id)} /></div>
                    <div><span>الاختبارات المجتازة</span><b>{toAr(passed)} من {toAr(quizzes.length)}</b></div>
                    <div><span>متوسط الدرجات</span><b>{average === null ? '—' : pct(average)}</b></div>
                    <div><span>عدد المحاولات</span><b>{toAr(attempts.length)}</b></div>
                </div>
            </section>

            <section className="ms-report__block">
                <h2>سجل الاختبارات</h2>
                <div className="ms-table-wrap">
                    <table className="ms-table">
                        <thead><tr><th>الاختبار</th><th>أفضل درجة</th><th>درجة الاجتياز</th><th>النتيجة</th><th>المحاولات</th><th>آخر محاولة</th></tr></thead>
                        <tbody>
                            {quizzes.map((quiz) => {
                                const quizAttempts = attempts.filter((attempt) => attempt.quizId === quiz.id);
                                const best = bestScore(state, student.id, quiz.id);
                                const passedQuiz = quizAttempts.some((attempt) => attempt.passed);
                                const last = quizAttempts[quizAttempts.length - 1];
                                return <tr key={quiz.id}>
                                    <td>{quiz.title}</td>
                                    <td>{best === null ? '—' : pct(best)}</td>
                                    <td>{toAr(quiz.passScore)}٪</td>
                                    <td>{best === null ? <span className="ms-muted">لم يبدأ</span> : passedQuiz ? <span className="ms-tone-mint">ناجح</span> : <span className="ms-tone-red">راسب</span>}</td>
                                    <td>{toAr(quizAttempts.length)}</td>
                                    <td>{last?.submittedAt ? formatDate(last.submittedAt) : '—'}</td>
                                </tr>;
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="ms-report__block ms-report__two">
                <div>
                    <h2>نقاط الضعف الحالية</h2>
                    {weak.length ? <ul className="ms-report__weak">
                        {weak.map((point) => <li key={point.topic}>
                            <div className="ms-weak__row"><span>{point.topic}</span><span className="ms-muted ms-small">{pct(point.mastery)} إتقان</span></div>
                            <Bar value={point.mastery} tone={point.mastery < 50 ? 'red' : 'amber'} />
                        </li>)}
                    </ul> : <p className="ms-muted">لا توجد نقاط ضعف مسجّلة.</p>}
                </div>
                <div>
                    <h2>الدروس المقترحة</h2>
                    <ul className="ms-lesson-list ms-lesson-list--plain">
                        {weak.map((point) => {
                            const lesson = lessonById(point.lessonId);
                            return <li key={point.topic}><Icon name="book" size={15} /><span>{lesson ? `الدرس ${toAr(lesson.orderNo)}: ${lesson.title}` : 'مراجعة عامة'}</span></li>;
                        })}
                        {!weak.length ? <li className="ms-muted">لا توجد دروس مقترحة.</li> : null}
                    </ul>
                </div>
            </section>

            <section className="ms-report__block">
                <h2>توصية النظام</h2>
                <p className="ms-report__rec">
                    {weak.length
                        ? `راجع ${lessonById(weak[0].lessonId)?.title || 'الدروس السابقة'} أولاً، ثم أعد محاولة الاختبار. تركيزك على «${weak[0].topic}» بيرفع درجتك أسرع من إعادة المحاولة من غير مراجعة.`
                        : 'أداؤك مستقر في الاختبارات المسجّلة. كمّل المسار بالترتيب وحافظ على المراجعة قبل كل اختبار.'}
                </p>
            </section>

            <footer className="ms-report__foot">
                <div>توقيع المعلم: {teacher?.name} — ______________</div>
                <div>مستوى · صفحة ١ من ١</div>
            </footer>
        </div>
        <div className="ms-report__actions">
            <Link to="/student" className="ms-btn ms-btn--soft">رجوع إلى لوحة الطالب</Link>
        </div>
    </div>;
}
