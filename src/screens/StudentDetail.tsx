import React, { useEffect, useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import {
    allowedAttempts, attemptWeakPoints, averageScore, bestScore, formatDate, lessonById, orderedQuizzes, pct,
    quizQuestions, studentAttempts, studentWeakPoints, toAr,
} from '../logic';
import { Avatar, Bar, Icon, Metric, Pill, SectionHead } from '../ui';

export function StudentDetail() {
    const { state, setAttemptOverride, updateStudentNumber, ready } = useStore();
    const [no, setNo] = useState('');
    const [noMsg, setNoMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
    const [savingNo, setSavingNo] = useState(false);
    useEffect(() => { setNo(state.users.find((u) => u.id === state.selectedStudentId)?.studentNo || ''); setNoMsg(null); }, [state.selectedStudentId]); // eslint-disable-line react-hooks/exhaustive-deps
    const student = state.users.find((user) => user.id === state.selectedStudentId);
    const teacher = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل بيانات الطالب…" />;

    if (!teacher || teacher.role !== 'teacher') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كمعلم</h2>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }
    if (!student) {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">اختر طالباً من لوحة المعلم</h2>
            <Link to="/teacher" className="ms-btn ms-btn--primary">رجوع إلى اللوحة</Link>
        </div></div>;
    }

    const attempts = studentAttempts(state, student.id);
    const average = averageScore(state, student.id);
    const weak = studentWeakPoints(state, student.id);
    const quizzes = orderedQuizzes();

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة المعلم · متابعة طالب"
            title={student.name}
            aside={<Link to="/teacher" className="ms-btn ms-btn--outline ms-btn--sm">رجوع إلى اللوحة</Link>}
        />

        <div className="ms-student-head">
            <Avatar name={student.name} photo={student.photo} size={54} />
            <div className="ms-student-head__info">
                <div className="ms-student-head__name">{student.name}</div>
                <div className="ms-muted ms-small" dir="ltr">{student.email}</div>
                <div className="ms-noedit">
                    <span className="ms-muted ms-small">الرقم الجامعي</span>
                    <input className="ms-noedit__input" dir="ltr" inputMode="numeric" value={no}
                        onChange={(event) => { setNo(event.target.value); setNoMsg(null); }} aria-label="الرقم الجامعي" />
                    <button type="button" className="ms-btn ms-btn--soft ms-btn--xs" disabled={savingNo}
                        onClick={async () => {
                            setSavingNo(true);
                            try { await updateStudentNumber(student.id, no.trim()); setNoMsg({ tone: 'ok', text: 'تم حفظ الرقم الجامعي.' }); }
                            catch (failure) { setNoMsg({ tone: 'bad', text: (failure as Error).message }); }
                            finally { setSavingNo(false); }
                        }}>حفظ</button>
                    {noMsg ? <span className={`ms-noedit__msg ${noMsg.tone === 'bad' ? 'is-bad' : 'is-ok'}`}>{noMsg.text}</span> : null}
                </div>
            </div>
            <Pill tone={average !== null && average >= 68 ? 'good' : 'amber'}>{average !== null && average >= 68 ? 'أداء مستقر' : 'يحتاج متابعة'}</Pill>
        </div>

        <div className="ms-metrics">
            <Metric icon="trend" label="متوسط الدرجات" value={average === null ? '—' : pct(average)} sub={`${toAr(attempts.length)} محاولة مسجّلة`} />
            <Metric icon="file" label="اختبارات مسلّمة" value={toAr(new Set(attempts.map((attempt) => attempt.quizId)).size)} sub={`من ${toAr(quizzes.length)} اختبار`} />
            <Metric icon="alert" label="نقاط ضعف مسجّلة" value={toAr(weak.length)} sub={weak[0]?.topic || 'لا يوجد'} />
            <Metric icon="award" label="أفضل نتيجة" value={attempts.length ? pct(Math.max(...attempts.map((attempt) => attempt.score))) : '—'} sub="أعلى درجة في محاولة واحدة" />
        </div>

        <div className="ms-split">
            <section className="ms-card">
                <h2 className="ms-h2">الدرجات والمحاولات لكل اختبار</h2>
                <div className="ms-table-wrap">
                    <table className="ms-table">
                        <thead><tr><th>الاختبار</th><th>الأسئلة</th><th>أفضل درجة</th><th>النتيجة</th><th>المحاولات</th><th>المسموح له</th><th>آخر محاولة</th></tr></thead>
                        <tbody>
                            {quizzes.map((quiz) => {
                                const quizAttempts = attempts.filter((attempt) => attempt.quizId === quiz.id);
                                const best = bestScore(state, student.id, quiz.id);
                                const passed = quizAttempts.some((attempt) => attempt.passed);
                                const last = quizAttempts[quizAttempts.length - 1];
                                const override = state.attemptOverrides.find((item) => item.studentId === student.id && item.quizId === quiz.id);
                                const allowed = allowedAttempts(state, student.id, quiz.id);
                                return <tr key={quiz.id}>
                                    <td>{quiz.title}</td>
                                    <td>{toAr(quizQuestions(quiz.id).length)}</td>
                                    <td>{best === null ? '—' : pct(best)}</td>
                                    <td>{best === null ? <span className="ms-muted">لم يبدأ</span> : passed ? <span className="ms-tone-mint">ناجح</span> : <span className="ms-tone-red">راسب</span>}</td>
                                    <td>{toAr(quizAttempts.length)}</td>
                                    <td>
                                        <div className="ms-attempt-ctl">
                                            <b className={override ? 'ms-tone-amber' : ''}>{toAr(allowed)}</b>
                                            <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" aria-label="زيادة المحاولات لهذا الطالب" title="زود محاولة للطالب ده في الاختبار ده" onClick={() => setAttemptOverride(student.id, quiz.id, allowed + 1)}>+</button>
                                            {override ? <>
                                                <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" aria-label="تقليل المحاولات لهذا الطالب" onClick={() => setAttemptOverride(student.id, quiz.id, Math.max(quizAttempts.length, allowed - 1))}>−</button>
                                                <button type="button" className="ms-btn ms-btn--soft ms-btn--xs" onClick={() => setAttemptOverride(student.id, quiz.id, null)}>رجوع للافتراضي</button>
                                            </> : <span className="ms-muted ms-small">افتراضي</span>}
                                        </div>
                                    </td>
                                    <td>{last?.submittedAt ? formatDate(last.submittedAt) : '—'}</td>
                                </tr>;
                            })}
                        </tbody>
                    </table>
                </div>

                <div className="ms-divider" />
                <h2 className="ms-h2">تفاصيل المحاولات</h2>
                <ul className="ms-attempts">
                    {[...attempts].reverse().map((attempt) => {
                        const quiz = quizzes.find((item) => item.id === attempt.quizId);
                        const points = attemptWeakPoints(attempt, attempts);
                        return <li key={attempt.id}>
                            <div className="ms-attempt__head">
                                <b>{quiz?.title}</b>
                                <span className={attempt.passed ? 'ms-tone-mint' : 'ms-tone-red'}>{pct(attempt.score)} · {attempt.passed ? 'ناجح' : 'راسب'}</span>
                            </div>
                            <div className="ms-muted ms-small">
                                المحاولة {toAr(attempt.attemptNo)} · {attempt.submittedAt ? formatDate(attempt.submittedAt) : ''} · {toAr(Math.round(attempt.durationSec / 60))} دقيقة
                                {attempt.mode === 'offline' ? ' · محلولة بدون اتصال' : ''}
                            </div>
                            {attempt.late ? <div className="ms-attempt__late">
                                <Pill tone="amber" icon="clock">وصلت بعد انتهاء الوقت</Pill>
                            </div> : null}
                            {points.length ? <div className="ms-attempt__weak">
                                {points.map((point) => <span key={point.topic} className="ms-chip ms-chip--bad">{point.topic}</span>)}
                            </div> : <div className="ms-muted ms-small">كل الإجابات صحيحة</div>}
                        </li>;
                    })}
                    {!attempts.length ? <li className="ms-muted">لا توجد محاولات بعد.</li> : null}
                </ul>
            </section>

            <aside className="ms-side">
                <div className="ms-card">
                    <h2 className="ms-h2">نقاط الضعف والدروس المقترحة</h2>
                    {weak.length ? <div className="ms-weak-list">
                        {weak.slice(0, 5).map((point) => <div className="ms-weak" key={point.topic}>
                            <div className="ms-weak__row"><span>{point.topic}</span><span className={point.mastery < 50 ? 'ms-tone-red' : 'ms-tone-amber'}>{pct(point.mastery)}</span></div>
                            <Bar value={point.mastery} tone={point.mastery < 50 ? 'red' : 'amber'} />
                            <div className="ms-weak__lesson">{lessonById(point.lessonId)?.title}</div>
                        </div>)}
                    </div> : <div className="ms-empty">مفيش نقاط ضعف مسجّلة.</div>}
                    <div className="ms-note ms-note--soft">
                        <Icon name="shield" size={15} />
                        <span>البيانات محسوبة من جدولي المحاولات والإجابات، وليست مُخزَّنة كأرقام ثابتة.</span>
                    </div>
                </div>
            </aside>
        </div>
    </div>;
}
