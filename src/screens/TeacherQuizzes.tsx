import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import { allQuizzes, questionCount, quizQuestions, toAr } from '../logic';
import { Icon, Metric, Pill, SectionHead } from '../ui';

export function TeacherQuizzes() {
    const { state, setQuizPublished, setQuizOpenToAll, setQuizTiming, deleteQuiz, selectQuizForEdit, ready } = useStore();
    const [confirming, setConfirming] = useState<string | null>(null);
    const [timingFor, setTimingFor] = useState<string | null>(null);
    const [minutes, setMinutes] = useState('10');
    const [opensAt, setOpensAt] = useState('');
    const [closesAt, setClosesAt] = useState('');
    const [timingError, setTimingError] = useState<string | null>(null);
    const [savingTiming, setSavingTiming] = useState(false);

    const openTiming = (quiz: { id: string; timeLimitMin: number; opensAt?: string; closesAt?: string }) => {
        setTimingFor(quiz.id);
        setMinutes(String(quiz.timeLimitMin));
        setOpensAt(quiz.opensAt ? quiz.opensAt.slice(0, 16) : '');
        setClosesAt(quiz.closesAt ? quiz.closesAt.slice(0, 16) : '');
        setTimingError(null);
    };

    const saveTiming = async (quizId: string) => {
        setSavingTiming(true);
        setTimingError(null);
        const result = await setQuizTiming(quizId, {
            timeLimitMin: Number(minutes),
            opensAt: opensAt ? new Date(opensAt).toISOString() : null,
            closesAt: closesAt ? new Date(closesAt).toISOString() : null,
        });
        setSavingTiming(false);
        if (result.ok) setTimingFor(null);
        else setTimingError(result.error || 'مش قادرين نحفظ الوقت');
    };
    const teacher = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل الاختبارات…" />;

    if (!teacher || teacher.role !== 'teacher') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كمعلم</h2>
            <p className="ms-muted">إدارة الاختبارات بتظهر بعد تسجيل الدخول بحساب معلم.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const quizzes = allQuizzes();
    const published = quizzes.filter((quiz) => quiz.published).length;
    const totalQuestions = quizzes.reduce((sum, quiz) => sum + quizQuestions(quiz.id).length, 0);

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة تحكم المعلم · محتوى المقرر"
            title="إدارة الاختبارات"
            aside={<div className="ms-head-actions">
                <Link to="/teacher/quizzes/edit" className="ms-btn ms-btn--primary ms-btn--sm" onClick={() => selectQuizForEdit(null)}>
                    <Icon name="plus" size={15} /> اختبار جديد
                </Link>
                <Link to="/teacher" className="ms-btn ms-btn--outline ms-btn--sm">
                    <Icon name="right" size={15} /> لوحة الأداء
                </Link>
            </div>}
        />

        <div className="ms-metrics">
            <Metric icon="file" label="اختبارات المقرر" value={toAr(quizzes.length)} sub="على كل الوحدات" />
            <Metric icon="eye" label="منشور للطلاب" value={toAr(published)} sub="ظاهر في مسار الطالب" />
            <Metric icon="lock" label="مسودات" value={toAr(quizzes.length - published)} sub="مخفية عن الطلاب" />
            <Metric icon="list" label="إجمالي الأسئلة" value={toAr(totalQuestions)} sub="في كل الاختبارات" />
        </div>

        <section className="ms-card">
            <div className="ms-card__head ms-card__head--wrap">
                <div>
                    <h2 className="ms-h2">قائمة الاختبارات</h2>
                    <div className="ms-muted ms-small">أي تعديل هنا بيظهر فوراً في مسار الطالب لو الاختبار منشور.</div>
                </div>
            </div>

            <div className="ms-admin-list">
                {quizzes.map((quiz) => {
                    const count = quizQuestions(quiz.id).length;
                    return <article className={`ms-admin-row ${quiz.published ? '' : 'is-draft'}`} key={quiz.id}>
                        <div className="ms-admin-row__main">
                            <div className="ms-admin-row__title">
                                <span className="ms-admin-row__unit">الوحدة {toAr(quiz.orderNo)}</span>
                                <b>{quiz.title}</b>
                                <Pill tone={quiz.published ? 'good' : 'neutral'} icon={quiz.published ? 'eye' : 'lock'}>
                                    {quiz.published ? 'منشور' : 'مسودة'}
                                </Pill>
                                {quiz.openToAll ? <Pill tone="amber" icon="key">مفتوح للكل</Pill> : null}
                            </div>
                            <div className="ms-admin-row__meta">
                                <span><Icon name="list" size={13} /> {questionCount(count)}</span>
                                <span><Icon name="target" size={13} /> الاجتياز {toAr(quiz.passScore)}٪</span>
                                <span><Icon name="refresh" size={13} /> {toAr(quiz.maxAttempts)} محاولات</span>
                                <span><Icon name="clock" size={13} /> {toAr(quiz.timeLimitMin)} دقيقة</span>
                                {quiz.opensAt || quiz.closesAt ? <span><Icon name="calendar" size={13} /> {
                                    quiz.opensAt && quiz.closesAt
                                        ? `متاح من ${new Date(quiz.opensAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })} إلى ${new Date(quiz.closesAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}`
                                        : quiz.opensAt
                                            ? `يفتح ${new Date(quiz.opensAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}`
                                            : `يقفل ${new Date(quiz.closesAt!).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}`
                                }</span> : null}
                            </div>
                            {timingFor === quiz.id ? <div className="ms-timeform">
                                <label className="ms-field">
                                    <span>مدة الاختبار (دقيقة)</span>
                                    <input type="number" min={1} max={180} value={minutes} onChange={(event) => setMinutes(event.target.value)} />
                                </label>
                                <label className="ms-field">
                                    <span>يفتح من (اختياري)</span>
                                    <input type="datetime-local" value={opensAt} onChange={(event) => setOpensAt(event.target.value)} />
                                </label>
                                <label className="ms-field">
                                    <span>يقفل في (اختياري)</span>
                                    <input type="datetime-local" value={closesAt} onChange={(event) => setClosesAt(event.target.value)} />
                                </label>
                                <div className="ms-timeform__actions">
                                    <button type="button" className="ms-btn ms-btn--primary ms-btn--xs" disabled={savingTiming} onClick={() => { void saveTiming(quiz.id); }}>
                                        {savingTiming ? 'بنحفظ…' : 'حفظ الوقت'}
                                    </button>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setTimingFor(null)}>إلغاء</button>
                                </div>
                                {timingError ? <div className="ms-timeform__error">{timingError}</div> : null}
                            </div> : null}
                        </div>
                        <div className="ms-admin-row__actions">
                            <button type="button" className="ms-btn ms-btn--soft ms-btn--xs" onClick={() => (timingFor === quiz.id ? setTimingFor(null) : openTiming(quiz))}>
                                <Icon name="clock" size={14} /> الوقت
                            </button>
                            <Link to="/teacher/quizzes/edit" className="ms-btn ms-btn--soft ms-btn--xs" onClick={() => selectQuizForEdit(quiz.id)}>
                                <Icon name="edit" size={14} /> تعديل
                            </Link>
                            <button type="button" className={`ms-btn ms-btn--xs ${quiz.published ? 'ms-btn--ghost' : 'ms-btn--primary'}`}
                                onClick={() => setQuizPublished(quiz.id, !quiz.published)}>
                                <Icon name={quiz.published ? 'lock' : 'eye'} size={14} /> {quiz.published ? 'إلغاء النشر' : 'نشر'}
                            </button>
                            <button type="button" className={`ms-btn ms-btn--xs ${quiz.openToAll ? 'ms-btn--danger' : 'ms-btn--soft'}`}
                                onClick={() => setQuizOpenToAll(quiz.id, !quiz.openToAll)}
                                aria-pressed={quiz.openToAll}>
                                <Icon name="key" size={14} /> {quiz.openToAll ? 'إغلاق للكل' : 'افتح للكل'}
                            </button>
                            {confirming === quiz.id
                                ? <span className="ms-admin-confirm">
                                    <span className="ms-small">تأكيد الحذف؟</span>
                                    <button type="button" className="ms-btn ms-btn--danger ms-btn--xs" onClick={() => { deleteQuiz(quiz.id); setConfirming(null); }}>
                                        حذف نهائي
                                    </button>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setConfirming(null)}>إلغاء</button>
                                </span>
                                : <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setConfirming(quiz.id)}>
                                    <Icon name="trash" size={14} /> حذف
                                </button>}
                        </div>
                    </article>;
                })}
                {!quizzes.length ? <div className="ms-empty">مفيش اختبارات لسه. ابدأ بـ «اختبار جديد».</div> : null}
            </div>
        </section>
    </div>;
}
