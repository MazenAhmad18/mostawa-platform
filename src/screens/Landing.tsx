import React from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { jumpTo } from '../ui';
import {
    bestScore, currentUnit, nextLockedQuiz, orderedQuizzes, passedCount, progressPercent, questionCount, quizQuestions, quizState,
    studentWeakPoints, toAr, lessonById, pct,
} from '../logic';
import { Bar, Icon, Metric, Pill, SectionHead } from '../ui';

const steps = [
    { n: 1, title: 'استلم حسابك من مسؤول النظام', text: 'مسؤول النظام هو اللي بيعمل حساب الطالب ويحطه في مجموعة معلمه، وبيوصلك الدخول على بريدك الجامعي.' },
    { n: 2, title: 'اختبر نفسك بالترتيب', text: 'كل اختبار مقفول لحد ما تجتاز اللي قبله بالدرجة المطلوبة.' },
    { n: 3, title: 'راجع نقاط ضعفك', text: 'تقرير فوري بيوريك الأسئلة الغلط والدروس اللي تراجعها قبل المحاولة الجديدة.' },
];

export function Landing() {
    const { state, ready } = useStore();
    const quizzes = orderedQuizzes();
    const sessionUser = state.users.find((user) => user.id === state.sessionUserId);
    const isReal = !!(sessionUser && sessionUser.role === 'student');
    // Only a signed-in student sees their own numbers here. A teacher or the admin sees no
    // student's data on the public page, and a visitor sees the empty state.
    const demoStudent = sessionUser
        ? (isReal ? sessionUser : undefined)
        : state.users.find((user) => user.id === 'u-mazen') ?? state.users.find((user) => user.role === 'student');

    const passed = demoStudent ? passedCount(state, demoStudent.id) : 0;
    const progress = demoStudent ? progressPercent(state, demoStudent.id) : 0;
    const available = demoStudent
        ? quizzes.find((quiz) => quizState(state, demoStudent.id, quiz.id) === 'available')
            || quizzes.find((quiz) => quizState(state, demoStudent.id, quiz.id) === 'failed')
        : undefined;
    const locked = demoStudent ? nextLockedQuiz(state, demoStudent.id) : undefined;
    const weak = demoStudent ? studentWeakPoints(state, demoStudent.id).slice(0, 2) : [];
    const startHref = sessionUser ? (sessionUser.role === 'admin' ? '/admin' : sessionUser.role === 'teacher' ? '/teacher' : '/student') : '/login';
    const passMark = quizzes[0]?.passScore ?? 68;
    // A visitor can only enter the quizzes that are actually published.
    const publishedCount = quizzes.filter((quiz) => quiz.published).length;

    // The nav can ask for a section from another page; scroll once the page has its data.
    React.useEffect(() => {
        if (!ready) return;
        let wanted: string | null = null;
        try { wanted = window.sessionStorage.getItem('mostawa.jump'); } catch { wanted = null; }
        if (!wanted) return;
        try { window.sessionStorage.removeItem('mostawa.jump'); } catch { /* ignore */ }
        jumpTo(wanted);
    }, [ready]);

    return <div className="ms-page">
        <section className="ms-hero">
            <div className="ms-hero__copy">
                <div className="ms-eyebrow">جامعة عين شمس · كلية التربية النوعية · قسم تكنولوجيا التعليم</div>
                <h1 className="ms-hero__title">اختبر نفسك في كل مستوى،<br />وما تتعثرش إلا وأنت جاهز</h1>
                <p className="ms-hero__lead">
                    «مستوى» منصة اختبارات تفاعلية متتابعة لمقرر <b>تحليل وتصميم نظم المعلومات</b>: بتقسم المقرر لاختبارات
                    متتابعة، والطالب ما بيدخلش اختبار إلا بعد ما يعدّي اللي قبله بالدرجة المطلوبة، وبعد كل محاولة بيوصله
                    تقرير فوري بنقاط ضعفه والدروس اللي لازم يراجعها.
                </p>
                <div className="ms-hero__actions">
                    <Link to={startHref} className="ms-btn ms-btn--primary">
                        <Icon name="play" size={16} /> {isReal ? 'كمّل من لوحتك' : 'ابدأ الاختبار الأول'}
                    </Link>
                    <Link to="/login" className="ms-btn ms-btn--outline">تسجيل الدخول</Link>
                </div>
                <div className="ms-stats">
                    <Metric icon="file" label="اختبارات متاحة الآن" value={ready ? `${toAr(publishedCount)} اختبارات` : '—'} sub="في مقرر واحد" />
                    <Metric icon="target" label="درجة الاجتياز المطلوبة" value={ready ? `${toAr(passMark)}٪` : '—'} sub="لكل اختبار وحدة" />
                    <Metric icon="clock" label="تغذية راجعة" value="فورية" sub="بعد كل محاولة" />
                </div>
            </div>

            <div className="ms-hero__panel">
                <div className="ms-preview">
                    <div className="ms-preview__head">
                        <Pill tone={progress >= 100 ? 'good' : 'mint'} icon="check">{progress >= 100 ? 'أتممت المقرر' : 'مستمر'}</Pill>
                        <h2>تقدمك في المقرر</h2>
                    </div>
                    <Bar value={progress} />
                    <div className="ms-preview__meta">
                        <span>{ready ? pct(progress) : '—'}</span>
                        <span>{ready ? `${toAr(passed)} من ${toAr(quizzes.length)} اختبارات` : 'جارٍ التحميل…'}</span>
                    </div>

                    <div className="ms-preview__block">
                        <div className="ms-preview__label">الاختبار المتاح الآن</div>
                        {available ? <div className="ms-available">
                            <span className="ms-available__icon"><Icon name="file" size={18} /></span>
                            <div className="ms-available__body">
                                <strong>{available.title}</strong>
                                <small>{questionCount(quizQuestions(available.id).length)} · {toAr(available.timeLimitMin)} دقيقة</small>
                            </div>
                            <Link to={startHref} className="ms-btn ms-btn--primary ms-btn--xs">ابدأ</Link>
                        </div> : <div className="ms-available ms-available--done">
                            <span className="ms-available__icon"><Icon name="award" size={18} /></span>
                            <div className="ms-available__body"><strong>اجتزت كل اختبارات المقرر</strong><small>راجع تقرير التقدم للتفاصيل</small></div>
                        </div>}
                    </div>

                    <div className="ms-preview__block">
                        <div className="ms-preview__row">
                            <span className="ms-preview__label">أهم نقاط الضعف</span>
                            <span className="ms-preview__hint">{locked ? `التالي مقفول: ${locked.title}` : `المستوى الحالي: ${demoStudent ? toAr(currentUnit(state, demoStudent.id)) : '—'}`}</span>
                        </div>
                        {weak.length ? weak.map((point) => <div className="ms-weak" key={point.topic}>
                            <div className="ms-weak__row"><span>{point.topic}</span><span className={point.mastery < 50 ? 'ms-tone-red' : 'ms-tone-amber'}>{pct(point.mastery)}</span></div>
                            <Bar value={point.mastery} tone={point.mastery < 50 ? 'red' : 'amber'} />
                            <div className="ms-weak__lesson">{lessonById(point.lessonId)?.title}</div>
                        </div>) : <div className="ms-empty-inline">مفيش نقاط ضعف مسجّلة، جرّب اختبار وحدة.</div>}
                    </div>
                    {!isReal && demoStudent ? <div className="ms-preview__foot">عرض تجريبي لبيانات الطالب «{demoStudent.name}»</div> : null}
                </div>
            </div>
        </section>

        <section className="ms-steps">
            {steps.map((step) => <article className="ms-step" key={step.n}>
                <span className="ms-step__num">{toAr(step.n)}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
            </article>)}
        </section>

        <section className="ms-band" id="ms-course">
            <SectionHead eyebrow="المقرر" title={ready ? `مسار المقرر — ${toAr(quizzes.length)} اختبارات متتابعة` : 'مسار المقرر'} aside={
                <Link to="/login" className="ms-btn ms-btn--outline ms-btn--sm">دخول المقرر</Link>
            } />
            <div className="ms-quiz-preview" id="ms-quizzes">
                {ready ? quizzes.map((quiz) => {
                    const st = demoStudent ? quizState(state, demoStudent.id, quiz.id) : 'available';
                    const score = demoStudent ? bestScore(state, demoStudent.id, quiz.id) : null;
                    return <div className={`ms-quiz-chip ms-quiz-chip--${st}`} key={quiz.id}>
                        <span className="ms-quiz-chip__n">{toAr(quiz.orderNo)}</span>
                        <span className="ms-quiz-chip__t">{quiz.title.replace(/^اختبار الوحدة [٠-٩]+: /, '')}</span>
                        <span className="ms-quiz-chip__s">{st === 'passed' ? `${pct(score ?? 0)} ✓` : st === 'locked' ? 'مقفول' : st === 'failed' ? 'لم يُجتز' : 'متاح'}</span>
                    </div>;
                }) : <div className="ms-empty-inline ms-quiz-preview__empty">جارٍ تحميل وحدات المقرر…</div>}
            </div>
        </section>

        <section className="ms-band ms-team" id="ms-team">
            <SectionHead
                eyebrow="مشروع تخرج"
                title="الفريق والمشرف"
                aside={<Link to="/login" className="ms-btn ms-btn--primary ms-btn--sm">
                    <Icon name="play" size={15} /> ابدأ من تسجيل الدخول
                </Link>}
            />
            <div className="ms-team__grid">
                <article className="ms-team__card ms-team__card--lead">
                    <div className="ms-team__role">إشراف</div>
                    <div className="ms-team__name">د. محمد مسعد</div>
                    <div className="ms-team__meta">مشرف المشروع · قسم تكنولوجيا التعليم</div>
                </article>
                {[
                    'مازن أحمد علي',
                    'مرام حسين محي الدين',
                    'إسراء محمد عبد الحكيم',
                    'مريم حسن عبد الحليم',
                    'مصطفى محمد فتحي',
                    'مينا محسن حلمي',
                    'يوسف إسماعيل فتوح',
                    'يوسف السيد أبو الحمد',
                    'يوسف محمد يوسف محمد',
                    'يوسف محمد محمد فؤاد',
                ].map((name) => <article className="ms-team__card" key={name}>
                    <div className="ms-team__role">فريق العمل</div>
                    <div className="ms-team__name">{name}</div>
                    <div className="ms-team__meta">كلية التربية النوعية · جامعة عين شمس</div>
                </article>)}
            </div>
            <div className="ms-team__foot">
                مشروع تخرج — قسم تكنولوجيا التعليم، كلية التربية النوعية، جامعة عين شمس · مقرر تحليل وتصميم نظم المعلومات
            </div>
        </section>

    </div>;
}
