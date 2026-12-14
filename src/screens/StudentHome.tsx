import React from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import {
    allowedAttempts, averageScore, bestScore, currentUnit, latestAttempt, lessonById, orderedQuizzes, passedCount, pct, questionCount,
    progressPercent, quizQuestions, quizState, studentAttempts, studentWeakPoints, toAr,
    myCourse,
} from '../logic';
import { Bar, Icon, Metric, Pill, SectionHead } from '../ui';
import { StudentAnnouncements } from './Announcements';

export function StudentHome() {
    const { state, startQuiz, ready } = useStore();
    const student = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل لوحة الطالب…" />;

    if (!student || student.role !== 'student') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كطالب</h2>
            <p className="ms-muted">لوحة الطالب بتظهر بعد تسجيل الدخول بحساب طالب مُفعّل.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const quizzes = orderedQuizzes();
    const progress = progressPercent(state, student.id);
    const passed = passedCount(state, student.id);
    const average = averageScore(state, student.id);
    const weak = studentWeakPoints(state, student.id).slice(0, 3);
    const attemptsCount = studentAttempts(state, student.id).length;
    const unit = currentUnit(state, student.id);
    const recommended = [...new Set(weak.map((point) => point.lessonId))].slice(0, 3).map((id) => lessonById(id)).filter(Boolean);
    const enrolledAt = state.enrollments.find((item) => item.studentId === student.id)?.decidedAt;

    return <div className="ms-page">
        <SectionHead
            eyebrow={`${myCourse(state)?.name || 'المقرر'} · الوحدة الحالية`}
            title={`أهلاً ${student.name.split(' ')[0]}، كمل من حيث ما وقفت`}
            aside={<Pill tone="good" icon="check">حسابك مُفعّل</Pill>}
        />

        <div className="ms-metrics">
            <Metric icon="trend" label="التقدم الكلي" value={pct(progress)} sub={`${toAr(passed)} من ${toAr(quizzes.length)} اختبارات مجتازة`}>
                <Bar value={progress} />
            </Metric>
            <Metric icon="file" label="الاختبارات المكتملة" value={`${toAr(passed)} من ${toAr(quizzes.length)}`} sub={`${toAr(attemptsCount)} محاولة مسجّلة`} />
            <Metric icon="target" label="متوسط درجاتك" value={average === null ? '—' : pct(average)} sub={`الحد الأدنى للاجتياز ${toAr(quizzes[0]?.passScore ?? 68)}٪`} />
            <Metric icon="bars" label="المستوى الحالي" value={quizzes.length ? `الوحدة ${toAr(unit)}` : '—'} sub={!quizzes.length ? 'مفيش اختبارات منشورة لسه' : unit <= quizzes.length ? quizzes[unit - 1].title.replace(/^اختبار الوحدة [٠-٩]+: /, '') : 'أتممت المقرر'} />
        </div>

        <StudentAnnouncements />

        <div className="ms-split">
            <section className="ms-card ms-card--path">
                <div className="ms-card__head">
                    <div>
                        <div className="ms-eyebrow">الترتيب إجباري</div>
                        <h2 className="ms-h2">مسار الاختبارات</h2>
                    </div>
                </div>
                <div className="ms-path">
                    {quizzes.map((quiz) => {
                        const st = quizState(state, student.id, quiz.id);
                        const score = bestScore(state, student.id, quiz.id);
                        const last = latestAttempt(state, student.id, quiz.id);
                        const attemptsUsed = studentAttempts(state, student.id, quiz.id).length;
                        const total = quizQuestions(quiz.id).length;
                        // One source of truth for the attempt numbers: the row prints these and the pill reads the same values.
                        const allowed = allowedAttempts(state, student.id, quiz.id);
                        const left = Math.max(0, allowed - attemptsUsed);
                        const exhausted = st === 'failed' && left === 0;
                        const canStart = (st === 'available' || st === 'failed') && !exhausted;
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
                            </div>
                            {st === 'passed' ? <Pill tone="good" icon="check">{pct(score ?? 0)}</Pill>
                                : st === 'locked' ? <Pill tone="neutral" icon="lock">مقفول</Pill>
                                    : exhausted ? <Pill tone="neutral" icon="lock">استنفدت المحاولات</Pill>
                                    : <Link to="/quiz" className="ms-btn ms-btn--primary ms-btn--xs" onClick={() => startQuiz(quiz.id)}>
                                        {st === 'failed' ? 'أعد المحاولة' : 'ابدأ الاختبار'}
                                    </Link>}
                            {st === 'locked' ? <div className="ms-path__lock">
                                يُفتح بعد اجتياز {previous ? previous.title : 'الاختبار السابق'} بدرجة {toAr(quiz.passScore)}٪
                            </div> : null}
                        </div>;
                    })}
                </div>
            </section>

            <aside className="ms-card ms-card--weak">
                <div className="ms-card__head">
                    <div>
                        <h2 className="ms-h2">نقاط تحتاج مراجعة</h2>
                        <div className="ms-muted ms-small">من آخر {toAr(Math.max(attemptsCount, 1))} محاولات مسجّلة</div>
                    </div>
                </div>
                {weak.length ? <>
                    <div className="ms-weak-list">
                        {weak.map((point) => <div className="ms-weak" key={point.topic}>
                            <div className="ms-weak__row"><span>{point.topic}</span><span className={point.mastery < 50 ? 'ms-tone-red' : 'ms-tone-amber'}>{pct(point.mastery)}</span></div>
                            <Bar value={point.mastery} tone={point.mastery < 50 ? 'red' : 'amber'} />
                        </div>)}
                    </div>
                    <div className="ms-divider" />
                    <div className="ms-subhead">الدروس المقترحة</div>
                    <ul className="ms-lesson-list">
                        {recommended.map((lesson) => <li key={lesson!.id}>
                            <Icon name="book" size={15} />
                            <span>{lesson!.title}</span>
                            <small>{toAr(lesson!.durationMin)} دقيقة</small>
                        </li>)}
                    </ul>
                </> : <div className="ms-empty">مفيش نقاط ضعف مسجّلة لحد الآن. ابدأ أول اختبار وهتشوف هنا اللي محتاج مراجعة.</div>}
                <Link to="/student/report" className="ms-btn ms-btn--soft ms-btn--block">عرض التقرير الكامل</Link>
                {enrolledAt ? <div className="ms-card__foot">تم تفعيل حسابك في المقرر</div> : null}
            </aside>
        </div>
    </div>;
}
