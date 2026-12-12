'use client';

import React from 'react';
import { Link } from '../../components/nav';
import { Icon, Pill, SectionHead } from '../ui';
import {
    listPackages, queueSubmission, removePackage, type OfflinePackage,
} from '../offline';
import { toAr } from '../logic';

const pct = (value: number) => `${toAr(Math.round(value))}٪`;

function remainingOf(deadlineAt: string) {
    const left = new Date(deadlineAt).getTime() - Date.now();
    const seconds = Math.max(0, Math.round(left / 1000));
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    return { seconds, label: `${toAr(Number(mm))}:${toAr(Number(ss))}` };
}

export function OfflineExam() {
    const [packages, setPackages] = React.useState<OfflinePackage[] | null>(null);
    const [active, setActive] = React.useState<OfflinePackage | null>(null);
    const [index, setIndex] = React.useState(0);
    const [answers, setAnswers] = React.useState<Record<string, string>>({});
    const [locked, setLocked] = React.useState<Record<string, boolean>>({});
    const [now, setNow] = React.useState(Date.now());
    const [done, setDone] = React.useState<{ score: number; correct: number; total: number; late: boolean } | null>(null);
    const [online, setOnline] = React.useState(true);

    React.useEffect(() => {
        void listPackages().then((items) => setPackages(items.sort((a, b) => a.quiz.title.localeCompare(b.quiz.title))));
        const tick = window.setInterval(() => setNow(Date.now()), 1000);
        const update = () => setOnline(navigator.onLine);
        update();
        window.addEventListener('online', update);
        window.addEventListener('offline', update);
        return () => {
            window.clearInterval(tick);
            window.removeEventListener('online', update);
            window.removeEventListener('offline', update);
        };
    }, []);

    const finish = React.useCallback(async (pack: OfflinePackage, chosen: Record<string, string>, auto: boolean) => {
        const total = pack.questions.length;
        const correct = pack.questions.filter((question) => chosen[question.id] === question.correctOptionId).length;
        const score = Math.round((correct / Math.max(1, total)) * 100);
        const startedAt = new Date(pack.deadlineAt).getTime() - (pack.quiz.timeLimitMin * 60 + 120) * 1000;
        const durationSec = Math.max(0, Math.min(pack.quiz.timeLimitMin * 60, Math.round((Date.now() - startedAt) / 1000)));
        await queueSubmission({
            token: pack.token,
            quizId: pack.quiz.id,
            title: pack.quiz.title,
            answers: pack.questions.map((question) => ({ questionId: question.id, optionId: chosen[question.id] ?? null })),
            clientDurationSec: durationSec,
            submittedAt: new Date().toISOString(),
            score,
            correct,
            total,
        });
        setDone({ score, correct, total, late: Date.now() > new Date(pack.deadlineAt).getTime() || auto });
        setActive(null);
        setPackages(await listPackages());
    }, []);

    React.useEffect(() => {
        if (!active || done) return;
        const { seconds } = remainingOf(active.deadlineAt);
        if (seconds <= 0) void finish(active, answers, true);
    }, [now, active, answers, done, finish]);

    if (done) {
        return <div className="ms-page ms-page--narrow">
            <SectionHead eyebrow="بدون اتصال" title="تم حفظ إجاباتك على التليفون" />
            <div className="ms-card ms-card--center">
                <div className="ms-result__score">{pct(done.score)}</div>
                <p className="ms-muted">
                    {toAr(done.correct)} من {toAr(done.total)} إجابة صحيحة.
                    {done.late ? ' الإجابات وصلت بعد انتهاء الوقت المسموح، فالمعلم هيشوفها متأخرة.' : ''}
                </p>
                <p className="ms-muted">هتتبعت للسيرفر أول ما النت يرجع، وهتلاقيها في «محاولاتي» بعدها.</p>
                <Link to="/student/quizzes" className="ms-btn ms-btn--primary">رجوع للاختبارات</Link>
            </div>
        </div>;
    }

    if (active) {
        const question = active.questions[index];
        const chosen = answers[question.id];
        const isLocked = Boolean(locked[question.id]);
        const remaining = remainingOf(active.deadlineAt);
        const last = index === active.questions.length - 1;
        return <div className="ms-page">
            <SectionHead
                eyebrow="اختبار محفوظ على التليفون · بدون اتصال"
                title={active.quiz.title}
                aside={<div className="ms-head-actions">
                    <Pill tone={remaining.seconds < 60 ? 'amber' : 'mint'} icon="clock">{remaining.label}</Pill>
                    <Pill tone="neutral">السؤال {toAr(index + 1)} من {toAr(active.questions.length)}</Pill>
                </div>}
            />
            <section className="ms-card">
                <div className="ms-eyebrow">{question.topic}</div>
                <h2 className="ms-h2">{question.text}</h2>
                <div className="ms-options">
                    {question.options.map((option) => {
                        const selected = chosen === option.id;
                        const isCorrect = isLocked && option.id === question.correctOptionId;
                        const isWrong = isLocked && selected && option.id !== question.correctOptionId;
                        return <button
                            key={option.id}
                            type="button"
                            className={`ms-option ${selected ? 'is-selected' : ''} ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-wrong' : ''} ${isLocked ? 'is-locked' : ''}`}
                            onClick={() => {
                                if (isLocked) return;
                                setAnswers((current) => ({ ...current, [question.id]: option.id }));
                                setLocked((current) => ({ ...current, [question.id]: true }));
                            }}
                        >
                            <span className="ms-option__radio" />
                            <span className="ms-option__text">{option.text}</span>
                        </button>;
                    })}
                </div>
                {isLocked ? <div className={`ms-feedback ${chosen === question.correctOptionId ? 'is-ok' : 'is-bad'}`}>
                    <Icon name={chosen === question.correctOptionId ? 'check' : 'alert'} size={15} />
                    <div>
                        <b>{chosen === question.correctOptionId ? 'إجابة صحيحة' : 'إجابة غير صحيحة'}</b>
                        {question.explanation ? <p>{question.explanation}</p> : null}
                    </div>
                </div> : null}
                <div className="ms-actions">
                    {index > 0 ? <button type="button" className="ms-btn ms-btn--soft" onClick={() => setIndex(index - 1)}>السابق</button> : null}
                    {last
                        ? <button type="button" className="ms-btn ms-btn--primary" onClick={() => void finish(active, answers, false)}>تسليم الاختبار</button>
                        : <button type="button" className="ms-btn ms-btn--primary" onClick={() => setIndex(index + 1)}>التالي</button>}
                </div>
            </section>
        </div>;
    }

    return <div className="ms-page">
        <SectionHead
            eyebrow="بدون اتصال"
            title="اختبارات محفوظة على التليفون"
            aside={<Pill tone={online ? 'mint' : 'amber'} icon={online ? 'check' : 'clock'}>{online ? 'متصل' : 'بدون اتصال'}</Pill>}
        />
        {packages === null ? <div className="ms-card"><div className="ms-empty">بنجهّز القائمة…</div></div>
            : !packages.length ? <div className="ms-card">
                <div className="ms-empty">مفيش اختبار محفوظ على التليفون. افتح «الاختبارات» واضغط «تحميل بدون نت» على الاختبار اللي عايز تحله من غير اتصال.</div>
                <Link to="/student/quizzes" className="ms-btn ms-btn--soft">الاختبارات</Link>
            </div>
                : <section className="ms-card">
                    <div className="ms-path">
                        {packages.map((pack) => {
                            const remaining = remainingOf(pack.deadlineAt);
                            const expired = remaining.seconds <= 0;
                            return <div className="ms-path__row" key={pack.token}>
                                <span className="ms-path__icon ms-path__icon--available"><Icon name="play" size={16} /></span>
                                <div className="ms-path__body">
                                    <div className="ms-path__title">{pack.quiz.title}</div>
                                    <div className="ms-path__meta">
                                        {toAr(pack.questions.length)} أسئلة · {toAr(pack.quiz.timeLimitMin)} دقيقة
                                        {expired ? ' · انتهى وقتها' : ` · فاضل ${remaining.label}`}
                                    </div>
                                </div>
                                <button type="button" className="ms-btn ms-btn--primary ms-btn--xs" onClick={() => {
                                    setActive(pack); setIndex(0); setAnswers({}); setLocked({}); setDone(null);
                                }}>{expired ? 'سلّم اللي جاوبته' : 'ابدأ'}</button>
                                <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={async () => {
                                    await removePackage(pack.quiz.id);
                                    setPackages(await listPackages());
                                }}>حذف</button>
                            </div>;
                        })}
                    </div>
                </section>}
    </div>;
}
