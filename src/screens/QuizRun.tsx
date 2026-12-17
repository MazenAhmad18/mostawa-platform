import React, { useEffect, useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { allowedAttempts, formatClock, myCourse, quizById, quizQuestions, toAr } from '../logic';
import { Icon } from '../ui';
import { Feedback } from './Feedback';

export function QuizRun() {
    const { state, answer, submitQuiz, startQuiz, busy } = useStore();
    const active = state.activeAttempt;
    const [index, setIndex] = useState(0);
    const [confirming, setConfirming] = useState(false);
    const [pending, setPending] = useState<string | null>(null);
    const [restartError, setRestartError] = useState<string | null>(null);
    const [tick, setTick] = useState(0);

    // A fresh attempt must always open on the first question: reset the local position whenever the attempt changes.
    const attemptKey = active ? `${active.quizId}:${active.startedAt}` : '';
    const [positionKey, setPositionKey] = useState(attemptKey);
    if (positionKey !== attemptKey) {
        setPositionKey(attemptKey);
        setIndex(0);
        setConfirming(false);
        setPending(null);
    }

    const quiz = active ? quizById(active.quizId) : undefined;
    // Read the catalogue on every render: the server only reveals a question's correct answer
    // once it has been answered, and a cached copy would keep the hidden version forever.
    const questions = active ? quizQuestions(active.quizId) : [];
    const remaining = active && quiz ? quiz.timeLimitMin * 60 - Math.floor((Date.now() - active.startedAt) / 1000) : 0;

    useEffect(() => {
        if (!active) return;
        const timer = setInterval(() => setTick((value) => value + 1), 1000);
        return () => clearInterval(timer);
    }, [active?.quizId, active?.startedAt]);

    useEffect(() => {
        if (active && quiz && remaining <= 0) {
            submitQuiz();
        }
    }, [tick, active?.quizId]);

    const goTo = (next: number) => {
        setPending(null);
        setIndex(Math.min(questions.length - 1, Math.max(0, next)));
    };

    if (!active) {
        if (busy) return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">جاري تحضير الاختبار…</h2>
            <p className="ms-muted">بنفتح لك محاولة جديدة على السيرفر.</p>
        </div></div>;
        if (state.lastAttemptId) return <Feedback />;
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">مفيش اختبار جارٍ</h2>
            <p className="ms-muted">اختار اختبار من مسار الاختبارات في لوحة الطالب.</p>
            <Link to="/student" className="ms-btn ms-btn--primary">رجوع إلى لوحة الطالب</Link>
        </div></div>;
    }

    if (!quiz) return null;

    const question = questions[index];
    const answeredCount = Object.keys(active.answers).length;
    const committed = active.answers[question.id];
    const revealed = !!committed;
    const isRight = committed === question.correctOptionId;
    const correctText = question.options.find((option) => option.id === question.correctOptionId)?.text || '';
    const chosen = committed || pending;

    return <div className="ms-page">
        <div className="ms-quizhead">
            <div>
                <div className="ms-eyebrow">{myCourse(state)?.name || 'المقرر'} · الوحدة {toAr(quiz.orderNo)}</div>
                <h1 className="ms-h1">{quiz.title}</h1>
            </div>
            <div className="ms-quizhead__pills">
                <span className="ms-pill ms-pill--mint">درجة الاجتياز {toAr(quiz.passScore)}٪</span>
                <span className={`ms-pill ms-pill--timer ${remaining <= 120 ? 'is-late' : ''}`}>
                    <Icon name="clock" size={14} /> {formatClock(remaining)}
                </span>
            </div>
        </div>

        <div className="ms-split ms-split--quiz">
            <section className="ms-card ms-card--question">
                <div className="ms-qhead">
                    <span className="ms-pill ms-pill--mint">السؤال {toAr(index + 1)} من {toAr(questions.length)}</span>
                    <span className="ms-muted ms-small">اختيار من متعدد — درجة واحدة · {question.topic}</span>
                </div>
                <h2 className="ms-question">{question.text}</h2>
                <div className="ms-options">
                    {question.options.map((option) => {
                        const selected = chosen === option.id;
                        const showCorrect = revealed && option.id === question.correctOptionId;
                        const showWrong = revealed && selected && !isRight;
                        return <button type="button" key={option.id}
                            className={`ms-option ${selected ? 'is-selected' : ''} ${showCorrect ? 'is-correct' : ''} ${showWrong ? 'is-wrong' : ''} ${revealed ? 'is-locked' : ''}`}
                            onClick={() => { if (!revealed) setPending(option.id); }}
                            disabled={revealed}
                            aria-pressed={selected}>
                            <span className="ms-option__radio" />
                            <span className="ms-option__text">{option.text}</span>
                            {showCorrect ? <Icon name="check" size={16} /> : null}
                            {showWrong ? <Icon name="close" size={16} /> : null}
                        </button>;
                    })}
                </div>

                {revealed ? <div className={`ms-feedback ${isRight ? 'is-good' : 'is-bad'}`}>
                    <div className="ms-feedback__head">
                        <span className="ms-feedback__badge">
                            <Icon name={isRight ? 'check' : 'close'} size={14} /> {isRight ? 'إجابة صحيحة' : 'إجابة خاطئة'}
                        </span>
                        <span className="ms-muted ms-small">الموضوع: {question.topic}</span>
                    </div>
                    {isRight ? null : <div className="ms-feedback__row">
                        <span>الإجابة الصحيحة</span>
                        <b>{correctText}</b>
                    </div>}
                    <div className="ms-feedback__why">
                        <Icon name="book" size={15} />
                        <span>{question.explanation}</span>
                    </div>
                    <div className="ms-feedback__foot">
                        <span className="ms-muted ms-small">الإجابة اتقفلت ومينفعش تتغير بعد التأكيد.</span>
                        {index < questions.length - 1
                            ? <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" onClick={() => goTo(index + 1)}>
                                السؤال التالي <Icon name="left" size={15} />
                            </button>
                            : <span className="ms-muted ms-small">دي آخر سؤال — راجع إجاباتك وسلّم من الشريط الجانبي.</span>}
                    </div>
                </div> : pending ? <div className="ms-confirm-inline">
                    <span className="ms-muted ms-small">اخترت إجابتك؟ بعد التأكيد تظهر النتيجة والتفسير فوراً ومش هتقدر تغيّرها.</span>
                    <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" onClick={async () => { const saved = await answer(question.id, pending); if (saved.ok) setPending(null); }}>
                        <Icon name="check" size={15} /> تأكيد الإجابة
                    </button>
                </div> : <div className="ms-hint-line">
                    <Icon name="target" size={14} /> اختار إجابة، وبعد التأكيد هتعرف على طول صح ولا غلط مع الإجابة الصحيحة وسطر تفسير.
                </div>}

                <div className="ms-qfoot">
                    <button type="button" className="ms-btn ms-btn--soft ms-btn--sm" disabled={index === 0} onClick={() => goTo(index - 1)}>
                        <Icon name="right" size={15} /> السابق
                    </button>
                    <span className="ms-muted ms-small">تم الإجابة على {toAr(answeredCount)} من {toAr(questions.length)} سؤال</span>
                    <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" disabled={index >= questions.length - 1}
                        onClick={() => goTo(index + 1)}>
                        التالي <Icon name="left" size={15} />
                    </button>
                </div>
            </section>

            <aside className="ms-card ms-card--map">
                <h2 className="ms-h2">خريطة الأسئلة</h2>
                <div className="ms-map">
                    {questions.map((item, itemIndex) => {
                        const picked = active.answers[item.id];
                        const done = !!picked;
                        const right = done && picked === item.correctOptionId;
                        return <button type="button" key={item.id}
                            className={`ms-map__cell ${itemIndex === index ? 'is-current' : done ? (right ? 'is-done' : 'is-missed') : ''}`}
                            onClick={() => goTo(itemIndex)} aria-label={`السؤال ${itemIndex + 1}`}>
                            {toAr(itemIndex + 1)}
                        </button>;
                    })}
                </div>
                <div className="ms-legend">
                    <span><i className="is-done" /> صح</span>
                    <span><i className="is-missed" /> غلط</span>
                    <span><i className="is-current" /> حالي</span>
                    <span><i /> لم يُجب</span>
                </div>
                <div className="ms-divider" />
                <div className="ms-subhead">تعليمات الاختبار</div>
                <ul className="ms-list ms-list--tight">
                    <li>درجة الاجتياز {toAr(quiz.passScore)}٪ أو أكثر.</li>
                    <li>بعد تأكيد كل إجابة تظهر النتيجة والتفسير فوراً، والإجابة تتقفل.</li>
                    <li>المحاولات المسموحة: {toAr(allowedAttempts(state, state.sessionUserId || '', quiz.id))} محاولات.</li>
                </ul>
                {confirming ? <div className="ms-confirm">
                    <div className="ms-confirm__text">تأكيد نهائي: هتتسلّم إجاباتك وتظهر النتيجة فوراً. فيه {toAr(questions.length - answeredCount)} سؤال بدون إجابة.</div>
                    <div className="ms-confirm__actions">
                        <button type="button" className="ms-btn ms-btn--primary ms-btn--block" onClick={() => submitQuiz()}>تأكيد التسليم</button>
                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--block" onClick={() => setConfirming(false)}>رجوع للأسئلة</button>
                    </div>
                </div> : <>
                    <div className="ms-warn"><Icon name="clock" size={14} /> عند انتهاء الوقت يتم تسليم إجاباتك تلقائياً.</div>
                    <button type="button" className="ms-btn ms-btn--primary ms-btn--block" onClick={() => setConfirming(true)}>تسليم الاختبار</button>
                </>}
                <button type="button" className="ms-linkish ms-linkish--block" onClick={async () => {
                    // The server only drops the open attempt and opens a new one when it is asked to
                    // restart; without the flag it handed the same attempt (and the same answers) back.
                    setRestartError(null);
                    const started = await startQuiz(quiz.id, { restart: true });
                    if (!started) setRestartError('مش قادرين نبدأ المحاولة من الأول دلوقتي. لو المحاولات خلصت أو وقت الاختبار قفل، كلّم المعلم.');
                }}>إعادة بدء المحاولة من الأول</button>
                {restartError ? <div className="ms-alert ms-alert--red" style={{ marginTop: 10 }}>
                    <Icon name="alert" size={15} />
                    <span>{restartError}</span>
                </div> : null}
            </aside>
        </div>
    </div>;
}
