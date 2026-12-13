import React from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import { formatDate, formatTime, pct, quizById, studentAttempts, toAr } from '../logic';
import { Icon, Metric, Pill, SectionHead } from '../ui';

// Every submitted attempt, newest first, each one opening its own full review.
export function StudentAttempts() {
    const { state, ready } = useStore();
    const student = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل محاولاتك…" />;

    if (!student || student.role !== 'student') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كطالب</h2>
            <p className="ms-muted">محاولاتك بتظهر بعد تسجيل الدخول بحساب الطالب.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const attempts = studentAttempts(state, student.id)
        .filter((attempt) => attempt.status === 'submitted')
        .sort((a, b) => new Date(b.submittedAt || b.startedAt).getTime() - new Date(a.submittedAt || a.startedAt).getTime());
    const passed = attempts.filter((attempt) => attempt.passed).length;
    const best = attempts.length ? Math.max(...attempts.map((attempt) => attempt.score)) : 0;

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة الطالب · سجل المحاولات"
            title="محاولاتي"
            aside={<Link to="/student" className="ms-btn ms-btn--soft ms-btn--sm"><Icon name="right" size={15} /> رجوع للوحة</Link>}
        />
        <div className="ms-metrics ms-metrics--three">
            <Metric icon="list" label="محاولات مسلّمة" value={toAr(attempts.length)} sub="في كل الاختبارات" />
            <Metric icon="check" label="محاولات ناجحة" value={toAr(passed)} sub="عدّت درجة الاجتياز" />
            <Metric icon="award" label="أفضل درجة" value={attempts.length ? pct(best) : '—'} sub="على كل المحاولات" />
        </div>

        <section className="ms-card">
            <div className="ms-card__head">
                <div>
                    <h2 className="ms-h2">سجل المحاولات</h2>
                    <div className="ms-muted ms-small">كل محاولة تفتح مراجعة كاملة: إجابتك، الإجابة الصحيحة، والشرح.</div>
                </div>
            </div>
            {attempts.length ? <div className="ms-admin-list">
                {attempts.map((attempt) => {
                    const quiz = quizById(attempt.quizId);
                    return <article className="ms-admin-row" key={attempt.id}>
                        <div className="ms-admin-row__main">
                            <div className="ms-admin-row__title">
                                <span className="ms-admin-row__unit">محاولة {toAr(attempt.attemptNo)}</span>
                                <b>{quiz ? quiz.title : 'اختبار لم يعد موجوداً'}</b>
                                <Pill tone={attempt.passed ? 'good' : 'red'} icon={attempt.passed ? 'check' : 'close'}>
                                    {attempt.passed ? 'مجتاز' : 'لم يُجتز'}
                                </Pill>
                                {attempt.late ? <Pill tone="amber" icon="clock">وصلت متأخرة</Pill> : null}
                            </div>
                            <div className="ms-admin-row__meta">
                                <span><Icon name="target" size={13} /> {pct(attempt.score)}</span>
                                <span><Icon name="calendar" size={13} /> {formatDate(attempt.submittedAt || attempt.startedAt)} — {formatTime(attempt.submittedAt || attempt.startedAt)}</span>
                                <span><Icon name="clock" size={13} /> {toAr(Math.max(1, Math.round(attempt.durationSec / 60)))} دقيقة</span>
                                <span><Icon name="list" size={13} /> {toAr(attempt.answers.length)} إجابة</span>
                            </div>
                        </div>
                        <div className="ms-admin-row__actions">
                            <Link to={`/student/attempts/${attempt.id}`} className="ms-btn ms-btn--soft ms-btn--xs">
                                <Icon name="eye" size={14} /> مراجعة
                            </Link>
                        </div>
                    </article>;
                })}
            </div> : <div className="ms-empty">مفيش محاولات مسلّمة لسه. ابدأ أول اختبار من لوحتك.</div>}
        </section>
    </div>;
}
