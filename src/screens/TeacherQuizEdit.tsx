import React, { useMemo, useState } from 'react';import { Link } from '../../components/nav';
import { useStore } from '../store';
import { allQuizzes, questionCount, quizById, quizQuestions, toAr } from '../logic';
import { Icon, Pill, SectionHead } from '../ui';
import type { Question, Quiz } from '../types';

type DraftOption = { id: string; text: string };
type DraftQuestion = { id: string; topic: string; text: string; options: DraftOption[]; correctId: string; explanation: string };

let seq = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq += 1)}`;

function emptyQuestion(topic: string): DraftQuestion {
    const id = nextId('dq');
    const options = [1, 2, 3, 4].map((n) => ({ id: `${id}-o${n}`, text: '' }));
    return { id, topic, text: '', options, correctId: '', explanation: '' };
}

export function TeacherQuizEdit() {
    const { state, ready, saveQuiz, selectQuizForEdit, setAttemptOverride } = useStore();
    const teacher = state.users.find((user) => user.id === state.sessionUserId);
    const editing = state.editingQuizId ? quizById(state.editingQuizId) : undefined;
    const overrides = editing ? state.attemptOverrides.filter((item) => item.quizId === editing.id) : [];
    const quizzes = allQuizzes();
    // A new quiz belongs to the signed-in teacher's own course, and its unit number is the next
    // free one inside that course. It used to be the seeded course id 'c1' and the seeded lesson
    // 'l1', so any teacher other than the owner of the seeded course could not save a quiz at all
    // (the server refused the course as not theirs) and a saved question pointed at another
    // course's lesson.
    const myCourse = (state.courses || []).find((course) => course.teacherId === teacher?.id);
    const courseQuizzes = (state.quizzes || []).filter((quiz) => quiz.courseId === myCourse?.id);
    const courseLessons = ((state as any).lessons || []).filter((lesson: any) => lesson.courseId === myCourse?.id);
    const nextOrder = courseQuizzes.length ? Math.max(...courseQuizzes.map((quiz) => quiz.orderNo)) + 1 : 1;
    const shortTitle = (value: string) => value.replace(/^اختبار الوحدة [٠-٩0-9]+:\s*/, '').trim();

    const [title, setTitle] = useState(editing?.title ?? '');
    const [orderNo, setOrderNo] = useState(editing?.orderNo ?? nextOrder);
    const [passScore, setPassScore] = useState(editing?.passScore ?? 68);
    const [maxAttempts, setMaxAttempts] = useState(editing?.maxAttempts ?? 3);
    const [timeLimitMin, setTimeLimitMin] = useState(editing?.timeLimitMin ?? 10);
    const [published, setPublished] = useState(editing?.published ?? false);
    const [openToAll, setOpenToAll] = useState(editing?.openToAll ?? false);
    const [draft, setDraft] = useState<DraftQuestion[]>(() => {
        if (!editing) return [emptyQuestion('')];
        const existing = quizQuestions(editing.id);
        if (!existing.length) return [emptyQuestion('')];
        return existing.map((question) => ({
            id: question.id,
            topic: question.topic,
            text: question.text,
            options: question.options.map((option) => ({ id: option.id, text: option.text })),
            correctId: question.correctOptionId,
            explanation: question.explanation || '',
        }));
    });
    const [errors, setErrors] = useState<string[]>([]);
    const [saved, setSaved] = useState(false);

    // The id this form writes to. A brand-new quiz keeps one id for the whole session: the save
    // used to mint a fresh id every time, so the second save (publish, timing, an edit) hit the
    // unit-clash check against the quiz it had just created and the change was dropped.
    const lastTarget = React.useRef<string | null>(editing?.id ?? null);
    const [draftQuizId, setDraftQuizId] = useState<string>(() => editing?.id ?? nextId('qz'));
    if ((editing?.id ?? null) !== lastTarget.current) {
        lastTarget.current = editing?.id ?? null;
        setDraftQuizId(editing?.id ?? nextId('qz'));
    }

    // The quiz arrives from the server after the first render, so the fields above start
    // on their defaults. Fill the form once the quiz is really here, and again if the
    // teacher opens a different quiz — never over a form they are already editing.
    const filledFor = React.useRef<string | null>(null);
    React.useEffect(() => {
        if (!editing || filledFor.current === editing.id) return;
        filledFor.current = editing.id;
        setTitle(editing.title);
        setOrderNo(editing.orderNo);
        setPassScore(editing.passScore);
        setMaxAttempts(editing.maxAttempts);
        setTimeLimitMin(editing.timeLimitMin);
        setPublished(editing.published);
        setOpenToAll(editing.openToAll);
        const existing = quizQuestions(editing.id);
        setDraft(existing.length ? existing.map((question) => ({
            id: question.id,
            topic: question.topic,
            text: question.text,
            options: question.options.map((option) => ({ id: option.id, text: option.text })),
            correctId: question.correctOptionId,
            explanation: question.explanation || '',
        })) : [emptyQuestion('')]);
    }, [editing]);

    // The form's defaults are computed on the first render, before the server data arrives, so a
    // new quiz started on unit ١ — the unit every course already has — and the save came back as
    // «الوحدة رقم ١ محجوزة». Once the state is in, move a fresh form to the next free unit.
    const unitPinned = React.useRef(false);
    React.useEffect(() => {
        if (editing || !ready || unitPinned.current) return;
        unitPinned.current = true;
        setOrderNo(nextOrder);
    }, [editing, ready, nextOrder]);

    const totalOptions = useMemo(() => draft.reduce((sum, question) => sum + question.options.length, 0), [draft]);

    if (!teacher || teacher.role !== 'teacher') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كمعلم</h2>
            <p className="ms-muted">تعديل الاختبارات متاح لحساب المعلم فقط.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    if (!ready) {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <p className="ms-muted">جارٍ تحميل بيانات الاختبار…</p>
        </div></div>;
    }

    const patchQuestion = (id: string, patch: Partial<DraftQuestion>) =>
        setDraft((current) => current.map((question) => (question.id === id ? { ...question, ...patch } : question)));

    const patchOption = (questionId: string, optionId: string, text: string) =>
        setDraft((current) => current.map((question) => (question.id === questionId
            ? { ...question, options: question.options.map((option) => (option.id === optionId ? { ...option, text } : option)) }
            : question)));

    const addOption = (questionId: string) =>
        setDraft((current) => current.map((question) => (question.id === questionId && question.options.length < 4
            ? { ...question, options: [...question.options, { id: nextId(`${question.id}-o`), text: '' }] }
            : question)));

    const removeOption = (questionId: string, optionId: string) =>
        setDraft((current) => current.map((question) => {
            if (question.id !== questionId || question.options.length <= 2) return question;
            const options = question.options.filter((option) => option.id !== optionId);
            return { ...question, options, correctId: question.correctId === optionId ? '' : question.correctId };
        }));

    const moveQuestion = (index: number, direction: -1 | 1) =>
        setDraft((current) => {
            const target = index + direction;
            if (target < 0 || target >= current.length) return current;
            const copy = [...current];
            const [item] = copy.splice(index, 1);
            copy.splice(target, 0, item);
            return copy;
        });

    const removeQuestion = (id: string) => setDraft((current) => current.filter((question) => question.id !== id));

    const submit = async () => {
        const found: string[] = [];
        if (!title.trim()) found.push('عنوان الاختبار مطلوب.');
        if (!draft.length) found.push('أضف سؤالاً واحداً على الأقل.');
        draft.forEach((question, index) => {
            const label = `السؤال ${toAr(index + 1)}`;
            if (!question.text.trim()) found.push(`${label}: نص السؤال مطلوب.`);
            const filled = question.options.filter((option) => option.text.trim());
            if (filled.length < 2) found.push(`${label}: لازم اختيارين على الأقل بنص.`);
            if (!question.correctId || !filled.some((option) => option.id === question.correctId)) found.push(`${label}: حدد الإجابة الصحيحة.`);
            if (!question.topic.trim()) found.push(`${label}: الموضوع مطلوب — بيستخدم في نقاط الضعف وفي مراجعة النتيجة.`);
            if (!question.explanation.trim()) found.push(`${label}: التفسير المختصر مطلوب.`);
        });
        setErrors(found);
        if (found.length) return;

        if (!editing && !myCourse) {
            setErrors(['مفيش مقرر مربوط بحسابك، فمش ممكن نحفظ اختبار. كلّم مسؤول النظام.']);
            return;
        }
        const quizId = editing?.id ?? draftQuizId;
        const quiz: Quiz = {
            id: quizId,
            courseId: editing?.courseId ?? myCourse!.id,
            orderNo: Math.max(1, Math.min(99, orderNo)),
            title: title.trim(),
            passScore: Math.max(1, Math.min(100, passScore)),
            timeLimitMin: Math.max(1, Math.min(180, timeLimitMin)),
            maxAttempts: Math.max(1, Math.min(10, maxAttempts)),
            lessonIds: editing?.lessonIds ?? [],
            published,
            openToAll,
        };
        const topic = shortTitle(quiz.title) || `الوحدة ${toAr(quiz.orderNo)}`;
        const questions: Question[] = draft.map((question, index) => ({
            id: `${quizId}-q${index + 1}`,
            quizId,
            lessonId: editing?.lessonIds[0] ?? courseLessons[0]?.id ?? '',
            topic: question.topic.trim() || topic,
            text: question.text.trim(),
            options: question.options.filter((option) => option.text.trim()).map((option, optionIndex) => ({ id: `${quizId}-q${index + 1}-o${optionIndex + 1}`, text: option.text.trim() })),
            correctOptionId: '',
            explanation: question.explanation.trim(),
        }));
        // Map the chosen correct option onto the compacted option list.
        draft.forEach((question, index) => {
            const chosen = question.options.find((option) => option.id === question.correctId);
            if (!chosen) return;
            const position = question.options.filter((option) => option.text.trim()).findIndex((option) => option.id === chosen.id);
            questions[index].correctOptionId = `${quizId}-q${index + 1}-o${position + 1}`;
        });

        const result = await saveQuiz(quiz, questions);
        if (!result.ok) {
            setErrors([result.error || 'مش قادرين نحفظ الاختبار. جرّب تاني.']);
            return;
        }
        setSaved(true);
        setErrors([]);
        // A quiz that has just been created is now an existing one, so the next save in this
        // same page updates it instead of trying to create it a second time.
        if (!editing) selectQuizForEdit(quizId);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return <div className="ms-page">
        <SectionHead
            eyebrow={editing ? 'تعديل اختبار موجود' : 'اختبار جديد'}
            title={editing ? 'تعديل الاختبار' : 'إنشاء اختبار'}
            aside={<div className="ms-head-actions">
                <Link to="/teacher/quizzes" className="ms-btn ms-btn--ghost ms-btn--sm" onClick={() => selectQuizForEdit(null)}>
                    <Icon name="right" size={15} /> رجوع للقائمة
                </Link>
                <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" onClick={submit}>
                    <Icon name="check" size={15} /> حفظ الاختبار
                </button>
            </div>}
        />

        {saved ? <div className="ms-admin-saved">
            <div className="ms-admin-saved__text">
                <Icon name="check" size={16} />
                <span>تم حفظ الاختبار. {published ? 'منشور للطلاب وبيظهر في مسارهم فوراً.' : 'محفوظ كمسودة ومش ظاهر للطلاب لحد ما تنشره.'}</span>
            </div>
            <div className="ms-admin-saved__actions">
                <Link to="/teacher/quizzes" className="ms-btn ms-btn--primary ms-btn--sm" onClick={() => selectQuizForEdit(null)}>رجوع لقائمة الاختبارات</Link>
                <button type="button" className="ms-btn ms-btn--ghost ms-btn--sm" onClick={() => setSaved(false)}>متابعة التعديل</button>
            </div>
        </div> : null}

        {errors.length ? <div className="ms-admin-errors">
            <div className="ms-admin-errors__head"><Icon name="alert" size={15} /> راجع الحقول دي قبل الحفظ</div>
            <ul>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
        </div> : null}

        <div className="ms-split ms-split--teacher">
            <section className="ms-card">
                <h2 className="ms-h2">بيانات الاختبار</h2>
                <div className="ms-form">
                    <label className="ms-field ms-field--wide">
                        <span>عنوان الاختبار</span>
                        <input type="text" value={title} placeholder="مثال: اختبار الوحدة ٦: الفهارس" onChange={(event) => setTitle(event.target.value)} />
                    </label>
                    <label className="ms-field">
                        <span>الوحدة (الترتيب)</span>
                        <input type="number" min={1} max={99} value={orderNo} onChange={(event) => setOrderNo(Number(event.target.value) || 1)} />
                    </label>
                    <label className="ms-field">
                        <span>درجة الاجتياز ٪</span>
                        <input type="number" min={1} max={100} value={passScore} onChange={(event) => setPassScore(Number(event.target.value) || 1)} />
                    </label>
                    <label className="ms-field">
                        <span>عدد المحاولات</span>
                        <input type="number" min={1} max={10} value={maxAttempts} onChange={(event) => setMaxAttempts(Number(event.target.value) || 1)} />
                    </label>
                    <label className="ms-field">
                        <span>مدة الاختبار (دقيقة)</span>
                        <input type="number" min={1} max={180} value={timeLimitMin} onChange={(event) => setTimeLimitMin(Number(event.target.value) || 1)} />
                    </label>
                </div>
                {orderNo > 1 && !openToAll ? <div className="ms-alert ms-alert--mint" style={{ marginBottom: 14 }}>
                    <Icon name="lock" size={15} />
                    <span>الاختبار ده مش أول اختبار في الترتيب، فما بيفتحش للطالب غير بعد ما يجتاز الاختبار اللي قبله — وده مستقل عن «عدد المحاولات». لو عايزه متاح للطالب برة الترتيب، استخدم «افتح الاختبار للكل» تحت.</span>
                </div> : null}
                <div className="ms-admin-state">
                    <div>
                        <b>حالة النشر</b>
                        <div className="ms-muted ms-small">الاختبار المنشور بيظهر للطلاب في المسار فوراً، والمسودة تفضل مخفية.</div>
                    </div>
                    <div className="ms-admin-state__actions">
                        <Pill tone={published ? 'good' : 'neutral'} icon={published ? 'eye' : 'lock'}>{published ? 'منشور' : 'مسودة'}</Pill>
                        <button type="button" className={`ms-btn ms-btn--sm ${published ? 'ms-btn--ghost' : 'ms-btn--primary'}`} onClick={() => setPublished((value) => !value)}>
                            {published ? 'إلغاء النشر' : 'نشر الاختبار'}
                        </button>
                    </div>
                </div>
                <div className="ms-admin-state">
                    <div>
                        <b>افتح الاختبار للكل</b>
                        <div className="ms-muted ms-small">لما يكون مفعّلاً، الطالب يقدر يدخل الاختبار ده من غير ما يجتاز اللي قبله. لما يتقفل، رجع للترتيب الإجباري.</div>
                    </div>
                    <div className="ms-admin-state__actions">
                        <Pill tone={openToAll ? 'amber' : 'neutral'} icon="key">{openToAll ? 'مفتوح للكل' : 'بالترتيب'}</Pill>
                        <button type="button" className={`ms-btn ms-btn--sm ${openToAll ? 'ms-btn--danger' : 'ms-btn--soft'}`} onClick={() => setOpenToAll((value) => !value)}>
                            {openToAll ? 'إغلاق للكل' : 'افتح الاختبار للكل'}
                        </button>
                    </div>
                </div>
                {editing ? <div className="ms-admin-state">
                    <div style={{ width: '100%' }}>
                        <b>استثناءات المحاولات لهذا الاختبار</b>
                        <div className="ms-muted ms-small">طلاب عندهم عدد محاولات مختلف عن باقي الفصل. الافتراضي للجميع {toAr(maxAttempts)} محاولات.</div>
                        <ul className="ms-list ms-list--tight" style={{ marginTop: 8 }}>
                            {overrides.length ? overrides.map((item) => {
                                const student = state.users.find((user) => user.id === item.studentId);
                                return <li key={item.studentId} className="ms-attempt-ctl">
                                    <span>{student ? student.name : item.studentId} — {toAr(item.maxAttempts)} محاولات</span>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setAttemptOverride(item.studentId, editing.id, null)}>رجوع للافتراضي</button>
                                </li>;
                            }) : <li className="ms-muted ms-small">مفيش استثناءات. زوّد محاولة لطالب من صفحة الطالب نفسه.</li>}
                        </ul>
                    </div>
                </div> : null}
            </section>

            <aside className="ms-card">
                <h2 className="ms-h2">ملخص سريع</h2>
                <ul className="ms-list ms-list--tight">
                    <li>عدد الأسئلة: {questionCount(draft.length)}</li>
                    <li>إجمالي الاختيارات: {toAr(totalOptions)}</li>
                    <li>كل سؤال لازم يكون فيه اختيارين على الأقل وإجابة صحيحة محددة.</li>
                    <li>التفسير المختصر بيظهر للطالب بعد كل سؤال وفي مراجعة النتيجة.</li>
                </ul>
                <div className="ms-divider" />
                <button type="button" className="ms-btn ms-btn--soft ms-btn--block ms-btn--sm" onClick={() => setDraft((current) => [...current, emptyQuestion(shortTitle(title))])}>
                    <Icon name="plus" size={15} /> إضافة سؤال
                </button>
            </aside>
        </div>

        <section className="ms-card ms-admin-questions">
            <div className="ms-card__head ms-card__head--wrap">
                <div>
                    <h2 className="ms-h2">أسئلة الاختبار</h2>
                    <div className="ms-muted ms-small">اكتب السؤال، أضف الاختيارات، حدد الإجابة الصحيحة، واكتب سطر التفسير.</div>
                </div>
                <span className="ms-chip"><Icon name="list" size={13} /> {toAr(draft.length)} سؤال</span>
            </div>

            {draft.map((question, index) => <article className="ms-admin-q" key={question.id}>
                <header className="ms-admin-q__head">
                    <span className="ms-admin-q__num">{toAr(index + 1)}</span>
                    <span className="ms-muted ms-small">سؤال {toAr(index + 1)} من {toAr(draft.length)}</span>
                    <div className="ms-admin-q__tools">
                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" aria-label="تحريك لأعلى" disabled={index === 0} onClick={() => moveQuestion(index, -1)}>
                            <Icon name="up" size={14} />
                        </button>
                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" aria-label="تحريك لأسفل" disabled={index === draft.length - 1} onClick={() => moveQuestion(index, 1)}>
                            <Icon name="down" size={14} />
                        </button>
                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" aria-label="حذف السؤال" title={draft.length === 1 ? 'الاختبار لازم يكون فيه سؤال واحد على الأقل' : 'حذف السؤال'} disabled={draft.length === 1} onClick={() => removeQuestion(question.id)}>
                            <Icon name="trash" size={14} />
                        </button>
                    </div>
                </header>

                <div className="ms-admin-q__row">
                    <label className="ms-field ms-admin-q__topic">
                        <span>الموضوع</span>
                        <input type="text" value={question.topic} placeholder="مثال: الصورة الثانية (2NF)"
                            onChange={(event) => patchQuestion(question.id, { topic: event.target.value })} />
                    </label>
                    <span className="ms-muted ms-small">الموضوع بيظهر في نقاط الضعف وفي مراجعة النتيجة.</span>
                </div>

                <label className="ms-field ms-field--wide">
                    <span>نص السؤال</span>
                    <textarea rows={2} value={question.text} placeholder="اكتب نص السؤال" onChange={(event) => patchQuestion(question.id, { text: event.target.value })} />
                </label>

                <div className="ms-admin-options">
                    {question.options.map((option, optionIndex) => <div className={`ms-admin-option ${question.correctId === option.id ? 'is-correct' : ''}`} key={option.id}>
                        <label className="ms-admin-option__pick">
                            <input type="radio" name={`correct-${question.id}`} checked={question.correctId === option.id}
                                onChange={() => patchQuestion(question.id, { correctId: option.id })} />
                            <span>الاختيار {toAr(optionIndex + 1)}</span>
                        </label>
                        <input type="text" value={option.text} placeholder={`نص الاختيار ${toAr(optionIndex + 1)}`}
                            onChange={(event) => patchOption(question.id, option.id, event.target.value)} />
                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" aria-label="حذف الاختيار"
                            disabled={question.options.length <= 2} onClick={() => removeOption(question.id, option.id)}>
                            <Icon name="close" size={14} />
                        </button>
                    </div>)}
                </div>
                <div className="ms-admin-q__foot">
                    <button type="button" className="ms-btn ms-btn--soft ms-btn--xs" disabled={question.options.length >= 4} onClick={() => addOption(question.id)}>
                        <Icon name="plus" size={14} /> إضافة اختيار
                    </button>
                    <span className="ms-muted ms-small">الصحيح: {question.options.find((option) => option.id === question.correctId)?.text.trim() || 'لم يُحدد'}</span>
                </div>

                <label className="ms-field ms-field--wide">
                    <span>التفسير المختصر (سطر واحد يظهر للطالب)</span>
                    <input type="text" value={question.explanation} placeholder="مثال: الصورة الثالثة بتشيل الاعتماد المتعدي بين الحقول."
                        onChange={(event) => patchQuestion(question.id, { explanation: event.target.value })} />
                </label>
            </article>)}

            {!draft.length ? <div className="ms-empty">مفيش أسئلة. اضغط «إضافة سؤال» للبدء.</div> : null}

            <div className="ms-admin-save">
                <button type="button" className="ms-btn ms-btn--soft ms-btn--sm" onClick={() => setDraft((current) => [...current, emptyQuestion(shortTitle(title))])}>
                    <Icon name="plus" size={15} /> إضافة سؤال
                </button>
                <div className="ms-admin-save__actions">
                    <Link to="/teacher/quizzes" className="ms-btn ms-btn--ghost ms-btn--sm" onClick={() => selectQuizForEdit(null)}>إلغاء</Link>
                    <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" onClick={submit}>
                        <Icon name="check" size={15} /> حفظ الاختبار
                    </button>
                </div>
            </div>
        </section>
    </div>;
}
