import React from 'react';
import { Link } from '../../components/nav';
import { downloadPackage, listPackages } from '../offline';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import {
    allowedAttempts, bestScore, latestAttempt, orderedQuizzes, passedCount, pct, questionCount, quizQuestions, quizState, studentAttempts, toAr,
    myCourse,
} from '../logic';
import { Icon, Pill, SectionHead } from '../ui';

const STATE_LABEL: Record<string, string> = {
    passed: 'مكتمل',
    available: 'متاح الآن',
    failed: 'متاح — أعد المحاولة',
    locked: 'مقفول',
};

export function Quizzes() {
    const { state, startQuiz, ready } = useStore();
    const student = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل الاختبارات…" />;
    const [saved, setSaved] = React.useState<string[]>([]);
    const [saving, setSaving] = React.useState<string | null>(null);
    const [saveError, setSaveError] = React.useState<string | null>(null);

    React.useEffect(() => {
        void listPackages().then((items) => setSaved(items.map((item) => item.quiz.id))).catch(() => {});
    }, []);

    const saveOffline = async (quizId: string) => {
        setSaving(quizId);
        setSaveError(null);
        try {
            await downloadPackage(quizId);
            setSaved((current) => [...current, quizId]);
        } catch (error: any) {
            setSaveError(error?.message || 'مش قادرين ننزّل الاختبار');
        } finally {
            setSaving(null);
        }
    };

    if (!student || student.role !== 'student') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كطالب</h2>
            <p className="ms-muted">قائمة الاختبارات بتظهر بعد تسجيل الدخول بحساب طالب مُفعّل.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const quizzes = orderedQuizzes();
    const passed = passedCount(state, student.id);
    const counts = quizzes.reduce((acc, quiz) => {
        const st = quizState(state, student.id, quiz.id);
        acc[st] = (acc[st] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    return <div className="ms-page">
        <SectionHead
            eyebrow={`${myCourse(state)?.name || 'المقرر'} · الاختبارات`}
            title="اختبارات المقرر"
            aside={<Pill tone="mint" icon="check">{toAr(passed)} من {toAr(quizzes.length)} مجتازة</Pill>}
        />

        {saveError ? <div className="ms-alert ms-alert--red"><Icon name="alert" size={15} /> {saveError}</div> : null}

        <div className="ms-counts">
            <div className="ms-mini"><span>مكتملة</span><b>{toAr(counts.passed || 0)}</b></div>
            <div className="ms-mini"><span>متاحة الآن</span><b>{toAr((counts.available || 0) + (counts.failed || 0))}</b></div>
            <div className="ms-mini"><span>مقفولة</span><b>{toAr(counts.locked || 0)}</b></div>
        </div>

        <section className="ms-card ms-card--path">
            <div className="ms-card__head">
                <div>
                    <div className="ms-eyebrow">الترتيب إجباري</div>
                    <h2 className="ms-h2">كل اختبارات المقرر</h2>
                </div>
                <Link to="/student" className="ms-btn ms-btn--soft ms-btn--sm">
                    <Icon name="right" size={15} /> لوحة تقدمي
                </Link>
            </div>
            <div className="ms-path">
                {!quizzes.length ? <div className="ms-empty">مفيش اختبارات منشورة في المقرر لسه. أول ما المعلم ينشر اختبار هتلاقيه هنا.</div> : null}
                {quizzes.map((quiz) => {
                    const st = quizState(state, student.id, quiz.id);
                    const score = bestScore(state, student.id, quiz.id);
                    const last = latestAttempt(state, student.id, quiz.id);
                    const attemptsUsed = studentAttempts(state, student.id, quiz.id).length;
                    const total = quizQuestions(quiz.id).length;
                    const allowed = allowedAttempts(state, student.id, quiz.id);
                    const left = Math.max(0, allowed - attemptsUsed);
                    const exhausted = st === 'failed' && left === 0;
                    const previous = quizzes[quiz.orderNo - 2];
                    return <div className={`ms-path__row ms-path__row--${st}`} key={quiz.id}>
                        <span className={`ms-path__icon ms-path__icon--${st}`}>
                            <Icon name={st === 'locked' ? 'lock' : st === 'passed' ? 'check' : st === 'failed' ? 'refresh' : 'play'} size={16} />
                        </span>
                        <div className="ms-path__body">
                            <div className="ms-path__title">{quiz.title}{quiz.openToAll ? <span className="ms-open-pill"><Icon name="key" size={12} /> مفتوح للكل</span> : null}</div>
                            <div className="ms-path__meta">
                                {questionCount(total)} · {toAr(quiz.timeLimitMin)} دقيقة · درجة الاجتياز {toAr(quiz.passScore)}٪
                                {` · ${toAr(attemptsUsed)} من ${toAr(allowed)} محاولات`}
                                {st === 'passed' && last ? ` · آخر درجة ${pct(last.score)}` : ''}
                                {st === 'failed' && last ? ` · آخر محاولة ${pct(last.score)}` : ''}
                            </div>
                            {st !== 'locked' && st !== 'passed' && !exhausted ? <div className="ms-path__offline">
                                {saved.includes(quiz.id)
                                    ? <Link to="/offline-exam" className="ms-btn ms-btn--soft ms-btn--xs">
                                        <Icon name="check" size={13} /> محفوظ على التليفون
                                    </Link>
                                    : <button type="button" className="ms-btn ms-btn--soft ms-btn--xs" disabled={saving === quiz.id}
                                        onClick={() => { void saveOffline(quiz.id); }}>
                                        <Icon name="down" size={13} /> {saving === quiz.id ? 'بننزّل…' : 'تحميل بدون نت'}
                                    </button>}
                            </div> : null}
                        </div>
                        {st === 'passed' ? <Pill tone="good" icon="check">{pct(score ?? 0)}</Pill>
                            : st === 'locked' ? <Pill tone="neutral" icon="lock">مقفول</Pill>
                                : exhausted
                                    ? <Pill tone="neutral" icon="lock">استنفدت المحاولات</Pill>
                                    : <Link to="/quiz" className="ms-btn ms-btn--primary ms-btn--xs" onClick={() => startQuiz(quiz.id)}>
                                        {st === 'failed' ? 'أعد المحاولة' : 'ابدأ الاختبار'}
                                    </Link>}
                        {exhausted ? <div className="ms-path__lock">
                            استنفدت المحاولات المسموحة ({toAr(allowed)}). راجع الدروس المطلوب مراجعتها وتواصل مع المعلم.
                        </div> : null}
                        {st === 'locked' ? <div className="ms-path__lock">
                            يُفتح بعد اجتياز {previous ? previous.title : 'الاختبار السابق'} بدرجة {toAr(quiz.passScore)}٪
                        </div> : null}
                    </div>;
                })}
            </div>
        </section>
    </div>;
}
