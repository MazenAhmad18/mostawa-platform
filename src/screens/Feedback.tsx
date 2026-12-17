import React from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import {
    allowedAttempts, attemptWeakPoints, formatDuration, lessonById, orderedQuizzes, pct, quizById, quizQuestions, studentAttempts, toAr,
} from '../logic';
import { Bar, Donut, Icon, Pill } from '../ui';

// Counted exactly the way the per-question marks below are: one row per question, correct only
// when the attempt carries an answer for that question marked correct.
function reviewRowsCount(attempt: { answers: { questionId: string; correct: boolean }[] }, questions: { id: string }[]): number {
    return questions.filter((question) => !!attempt.answers.find((answer) => answer.questionId === question.id && answer.correct)).length;
}

export function Feedback({ attemptId, reviewOnly = false }: { attemptId?: string; reviewOnly?: boolean } = {}) {
    const { state, startQuiz } = useStore();
    const attempt = state.attempts.find((item) => item.id === (attemptId || state.lastAttemptId));

    if (!attempt) {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">مفيش نتيجة لعرضها</h2>
            <Link to="/student" className="ms-btn ms-btn--primary">رجوع إلى لوحة الطالب</Link>
        </div></div>;
    }

    const quiz = quizById(attempt.quizId)!;
    const questions = attempt.questions && attempt.questions.length ? attempt.questions : quizQuestions(attempt.quizId);
    // One source for every number on this page: the same rows the review marks below are built from.
    const correct = reviewRowsCount(attempt, questions);
    const wrong = questions.length - correct;
    const weak = attemptWeakPoints(attempt, studentAttempts(state, attempt.studentId));
    // How many attempts this student is allowed on this quiz, and how many are already used. The
    // result page used to offer «أعد المحاولة» after the last one, and pressing it did nothing.
    const attemptsUsed = studentAttempts(state, attempt.studentId, quiz.id).length;
    const allowed = allowedAttempts(state, attempt.studentId, quiz.id);
    const exhausted = !attempt.passed && attemptsUsed >= allowed;
    const wrongRows = questions
        .map((question) => ({ question, answer: attempt.answers.find((item) => item.questionId === question.id) }))
        .filter((row) => !row.answer || !row.answer.correct)
        .map((row) => ({
            text: row.question.text,
            topic: row.question.topic,
            correctText: row.question.options.find((option) => option.id === row.question.correctOptionId)?.text || '',
            lessonId: row.question.lessonId,
        }));
    const reviewRows = questions.map((question, qIndex) => {
        const given = attempt.answers.find((item) => item.questionId === question.id);
        return {
            n: qIndex + 1,
            text: question.text,
            topic: question.topic,
            correct: !!given?.correct,
            yourText: question.options.find((option) => option.id === given?.optionId)?.text || 'لم تُجب',
            correctText: question.options.find((option) => option.id === question.correctOptionId)?.text || '',
            explanation: question.explanation,
        };
    });
    const ordered = orderedQuizzes();
    const next = ordered.find((item) => item.orderNo === quiz.orderNo + 1);
    const lessonsToReview = [...new Set(weak.map((point) => point.lessonId))].map((id) => lessonById(id)).filter(Boolean);

    return <div className="ms-page">
        <div className="ms-quizhead">
            <div>
                <div className="ms-eyebrow">نتيجة · اختبار الوحدة {toAr(quiz.orderNo)}</div>
                <h1 className="ms-h1">تغذية راجعة فورية</h1>
            </div>
            <Pill tone={attempt.passed ? 'good' : 'red'} icon={attempt.passed ? 'check' : 'close'}>
                {attempt.passed ? 'اجتزت الاختبار' : 'لم تجتز الاختبار'}
            </Pill>
        </div>

        <div className="ms-split">
            <section className="ms-card ms-card--result">
                <div className="ms-result">
                    <div className="ms-result__score">
                        <div className="ms-result__title">درجتك {toAr(correct)} من {toAr(questions.length)}</div>
                        <div className="ms-muted ms-small">درجة الاجتياز المطلوبة {toAr(quiz.passScore)}٪ · أجبت {toAr(correct)} إجابات صحيحة من {toAr(questions.length)}</div>
                        <div className="ms-chips">
                            <span className="ms-chip ms-chip--mint"><Icon name="target" size={13} /> النسبة {pct(attempt.score)}</span>
                            <span className="ms-chip ms-chip--good"><Icon name="check" size={13} /> {toAr(correct)} صحيحة</span>
                            <span className="ms-chip ms-chip--bad"><Icon name="close" size={13} /> {toAr(wrong)} خاطئة</span>
                            <span className="ms-chip"><Icon name="clock" size={13} /> الوقت المستغرق {formatDuration(attempt.durationSec)}</span>
                        </div>
                    </div>
                    <Donut value={attempt.score} tone={attempt.passed ? 'mint' : 'red'} />
                </div>

                <div className="ms-divider" />

                <div className="ms-subhead ms-subhead--split">
                    <span>نقاط ضعفك في هذه المحاولة</span>
                    <span className="ms-muted ms-small">مرتبة حسب عدد الأسئلة التي غلطت فيها</span>
                </div>
                {weak.length ? <div className="ms-weak-list">
                    {weak.map((point) => <div className="ms-weak" key={point.topic}>
                        <div className="ms-weak__row">
                            <span className={point.mastery < 50 ? 'ms-tone-red' : 'ms-tone-amber'}>{point.wrongCount === 1 ? 'سؤال واحد' : `${toAr(point.wrongCount)} أسئلة`}</span>
                            <span>{point.topic}</span>
                            <span className="ms-muted ms-small">{pct(point.mastery)} إتقان</span>
                        </div>
                        <Bar value={point.mastery} tone={point.mastery < 50 ? 'red' : 'amber'} />
                    </div>)}
                </div> : <div className="ms-empty">مفيش نقاط ضعف في المحاولة دي.</div>}

                {attempt.passed
                    ? <div className="ms-alert ms-alert--mint">
                        <Icon name="check" size={16} />
                        <span>{next ? `مبروك، اجتزت الاختبار. الاختبار التالي (${next.title}) اتفتح لك.` : 'مبروك، ده آخر اختبار في المقرر واجتزته.'}</span>
                    </div>
                    : <div className="ms-alert ms-alert--amber">
                        <Icon name="lock" size={16} />
                        <span>{next ? `الاختبار التالي (${next.title}) يظل مقفولاً حتى تجتاز هذا الاختبار بدرجة ${toAr(quiz.passScore)}٪ على الأقل.` : `لازم تجتاز بدرجة ${toAr(quiz.passScore)}٪ لإكمال المقرر.`}</span>
                    </div>}

                {exhausted ? <div className="ms-alert ms-alert--amber">
                    <Icon name="lock" size={16} />
                    <span>استنفدت المحاولات المسموحة ({toAr(allowed)}). راجع الدروس المطلوب مراجعتها وتواصل مع المعلم.</span>
                </div> : null}

                <div className="ms-result__actions">
                    {reviewOnly
                        ? <>
                            <Link to="/student/attempts" className="ms-btn ms-btn--primary">رجوع لمحاولاتي</Link>
                            <Link to="/student" className="ms-btn ms-btn--soft">لوحة الطالب</Link>
                        </>
                        : <>
                            {attempt.passed
                                ? next ? <Link to="/quiz" className="ms-btn ms-btn--primary" onClick={() => startQuiz(next.id)}>
                                    <Icon name="play" size={15} /> ابدأ الاختبار التالي
                                </Link> : null
                                : exhausted ? null
                                : <Link to="/quiz" className="ms-btn ms-btn--primary" onClick={() => startQuiz(quiz.id)}>
                                    <Icon name="refresh" size={15} /> أعد المحاولة
                                </Link>}
                            <Link to="/student" className="ms-btn ms-btn--soft">مراجعة لوحة الطالب</Link>
                        </>}
                </div>
            </section>

            <aside className="ms-card ms-card--lessons">
                <h2 className="ms-h2">الدروس المطلوب مراجعتها</h2>
                <div className="ms-muted ms-small">مرتبة حسب الأسئلة التي غلطت فيها</div>
                {lessonsToReview.length ? <ul className="ms-lesson-list ms-lesson-list--rich">
                    {lessonsToReview.map((lesson) => {
                        const related = weak.find((point) => point.lessonId === lesson!.id);
                        return <li key={lesson!.id}>
                            <Icon name="book" size={15} />
                            <div>
                                <span>الدرس {toAr(lesson!.orderNo)}: {lesson!.title}</span>
                                <small>{toAr(lesson!.durationMin)} دقيقة · يعالج {related?.wrongCount === 1 ? 'سؤالاً واحداً' : `${toAr(related?.wrongCount || 0)} أسئلة`} غلطت فيها</small>
                            </div>
                        </li>;
                    })}
                </ul> : <div className="ms-empty">مفيش دروس مقترحة للمحاولة دي.</div>}

                <div className="ms-divider" />
                <div className="ms-subhead">الأسئلة الخاطئة</div>
                <div className="ms-table-wrap">
                    <table className="ms-table ms-table--compact">
                        <thead><tr><th>السؤال</th><th>الموضوع</th><th>الإجابة الصحيحة</th></tr></thead>
                        <tbody>
                            {wrongRows.map((row, rowIndex) => <tr key={`${row.text}-${rowIndex}`}>
                                <td>{row.text}</td>
                                <td>{row.topic}</td>
                                <td className="ms-tone-mint">{row.correctText}</td>
                            </tr>)}
                            {!wrongRows.length ? <tr><td colSpan={3} className="ms-muted">كل الإجابات صحيحة.</td></tr> : null}
                        </tbody>
                    </table>
                </div>
                <div className="ms-note ms-note--soft">
                    <Icon name="shield" size={15} />
                    <span>إشعار للمعلم يُسجَّل تلقائياً عند وصول نتيجة المحاولة إلى لوحة التحكم.</span>
                </div>
            </aside>
        </div>

        <section className="ms-card ms-review">
            <div className="ms-card__head">
                <div>
                    <div className="ms-eyebrow">مراجعة كاملة</div>
                    <h2 className="ms-h2">مراجعة سؤال بسؤال</h2>
                    <div className="ms-muted ms-small">كل أسئلة الاختبار: إجابتك، الإجابة الصحيحة، وسطر تفسير لكل سؤال.</div>
                </div>
                <div className="ms-chips">
                    <span className="ms-chip ms-chip--good"><Icon name="check" size={13} /> {toAr(correct)} صحيحة</span>
                    <span className="ms-chip ms-chip--bad"><Icon name="close" size={13} /> {toAr(wrong)} خاطئة</span>
                </div>
            </div>
            <ol className="ms-review__list">
                {reviewRows.map((row) => <li key={row.n} className={`ms-review__item ${row.correct ? 'is-good' : 'is-bad'}`}>
                    <div className="ms-review__head">
                        <span className="ms-review__num">{toAr(row.n)}</span>
                        <span className="ms-review__q">{row.text}</span>
                        <span className={`ms-chip ${row.correct ? 'ms-chip--good' : 'ms-chip--bad'}`}>
                            <Icon name={row.correct ? 'check' : 'close'} size={12} /> {row.correct ? 'صحيحة' : 'خاطئة'}
                        </span>
                    </div>
                    <div className="ms-review__meta">
                        <span>إجابتك: <b className={row.correct ? 'ms-tone-mint' : 'ms-tone-red'}>{row.yourText}</b></span>
                        {row.correct ? null : <span>الإجابة الصحيحة: <b className="ms-tone-mint">{row.correctText}</b></span>}
                        <span className="ms-muted ms-small">الموضوع: {row.topic}</span>
                    </div>
                    <div className="ms-review__why"><Icon name="book" size={14} /><span>{row.explanation}</span></div>
                </li>)}
            </ol>
        </section>
    </div>;
}
