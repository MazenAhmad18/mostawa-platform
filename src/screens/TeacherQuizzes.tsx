import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { allQuizzes, questionCount, quizQuestions, toAr } from '../logic';
import { Icon, Metric, Pill, SectionHead } from '../ui';

export function TeacherQuizzes() {
    const { state, setQuizPublished, setQuizOpenToAll, deleteQuiz, selectQuizForEdit } = useStore();
    const [confirming, setConfirming] = useState<string | null>(null);
    const teacher = state.users.find((user) => user.id === state.sessionUserId);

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
                            </div>
                        </div>
                        <div className="ms-admin-row__actions">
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
