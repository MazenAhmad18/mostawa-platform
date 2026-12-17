'use client';
import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore, type AccountDraft } from '../store';
import { Loading } from '../../components/loading';
import { formatDate, formatTime, pendingEnrollments, recentDecisions, toAr } from '../logic';
import { Avatar, Icon, Metric, Pill, SectionHead } from '../ui';

type Notice = { tone: 'ok' | 'bad'; text: string } | null;
type Temp = { id: string; name: string; password: string } | null;

const emptyDraft: AccountDraft = {
    role: 'student', name: '', email: '', password: '',
    studentNo: '', group: '', phone: '', title: '', department: '', academicYear: null,
};

const YEAR_NAMES: Record<number, string> = { 1: 'السنة الأولى', 2: 'السنة الثانية', 3: 'السنة الثالثة', 4: 'السنة الرابعة' };

const roleLabel = (role: string) => role === 'admin' ? 'مسؤول النظام' : role === 'staff' ? 'الإدارة' : role === 'teacher' ? 'معلم' : 'طالب';

export function Admin() {
    const { state, createAccount, updateAccount, deleteStudent, deleteTeacher, resetStudentPassword, setAccountActive, moveStudent, approve, reject, ready } = useStore();
    const [notice, setNotice] = useState<Notice>(null);
    const [draft, setDraft] = useState<AccountDraft>(emptyDraft);
    const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [filter, setFilter] = useState<'all' | 'teacher' | 'student' | 'staff'>('all');
    const [query, setQuery] = useState('');
    const [confirming, setConfirming] = useState<string | null>(null);
    const [rejecting, setRejecting] = useState<string | null>(null);
    const [reason, setReason] = useState('');
    const [temp, setTemp] = useState<Temp>(null);
    const [moving, setMoving] = useState<string | null>(null);
    const [moveTo, setMoveTo] = useState('');

    const me = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل الحسابات…" />;

    if (!me || me.role !== 'admin') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">لوحة مسؤول النظام</h2>
            <p className="ms-muted">الحسابات بتظهر بعد تسجيل الدخول بحساب مسؤول النظام.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
            <p className="ms-muted ms-small">أول مرة والمنصة لسه مفيهاش مسؤول نظام؟ <Link to="/admin/setup">إنشاء حساب مسؤول النظام</Link></p>
        </div></div>;
    }

    const pending = pendingEnrollments(state);
    const decisions = recentDecisions(state).slice(0, 4);
    const teachers = state.users.filter((user) => user.role === 'teacher');
    const students = state.users.filter((user) => user.role === 'student');
    const admins = state.users.filter((user) => user.role === 'admin');
    const staff = state.users.filter((user) => user.role === 'staff');
    const draftTeacherId = draft.teacherId || teachers[0]?.id || '';

    // Which teacher a student belongs to, read through the enrollment and its course.
    const teacherOf = (studentId: string) => {
        const enrollment = state.enrollments.find((item) => item.studentId === studentId);
        const course = enrollment ? (state.courses || []).find((item) => item.id === enrollment.courseId) : undefined;
        return course ? state.users.find((user) => user.id === course.teacherId)?.name : undefined;
    };

    const needle = query.trim().toLowerCase();
    const accounts = [...admins, ...staff, ...teachers, ...students]
        .filter((user) => filter === 'all' || user.role === filter)
        .filter((user) => !needle
            || user.name.toLowerCase().includes(needle)
            || user.email.toLowerCase().includes(needle)
            || (user.studentNo || '').includes(needle));

    const setField = (key: keyof AccountDraft) => (event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.target.value;
        setDraft((current) => ({ ...current, [key]: value }));
        setDraftErrors((current) => ({ ...current, [key]: '' }));
        setNotice(null);
    };

    const switchRole = (role: 'teacher' | 'student' | 'staff') => {
        setDraft((current) => ({ ...current, role }));
        setDraftErrors({});
        setNotice(null);
    };

    const submit = async () => {
        setSaving(true);
        setNotice(null);
        const result = await createAccount({ ...draft, teacherId: draft.role === 'student' ? draftTeacherId : undefined });
        setSaving(false);
        if (!result.ok) {
            setDraftErrors(result.errors || {});
            setNotice({ tone: 'bad', text: result.error || 'مش قادرين نعمل الحساب.' });
            return;
        }
        setNotice({
            tone: 'ok',
            text: draft.role === 'teacher'
                ? `اتعمل حساب المعلم ${draft.name.trim()} — سلّمه البريد وكلمة المرور، وهو هيغيّرها أول دخول.`
                : draft.role === 'staff'
                    ? `اتعمل حساب الإدارة ${draft.name.trim()} — بيدخل من تبويب «الإدارة» ويشوف متابعة الأداء، ومش بيعمل حسابات.`
                    : `اتعمل حساب الطالب ${draft.name.trim()} ومُفعّل في المقرر — سلّمه البريد وكلمة المرور، وهو هيغيّرها أول دخول.`,
        });
        setDraft({ ...emptyDraft, role: draft.role });
        setDraftErrors({});
    };

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة مسؤول النظام · إدارة الحسابات"
            title="الحسابات"
            aside={<div className="ms-head-actions">
                <span className="ms-pill ms-pill--neutral"><Icon name="shield" size={14} /> من غير اختبارات ولا درجات</span>
            </div>}
        />

        <div className="ms-metrics ms-metrics--three">
            <Metric icon="user" label="المعلمون" value={toAr(teachers.length)} sub="حسابات المعلمين" />
            <Metric icon="users" label="الطلاب" value={toAr(students.length)} sub={`${toAr(students.filter((student) => student.status === 'active').length)} مُفعّل`} />
            <Metric icon="clock" label="طلبات بانتظار القرار" value={toAr(pending.length)} sub="طلبات من التسجيل الذاتي" />
        </div>

        {notice ? <div className={`ms-alert ms-alert--${notice.tone === 'ok' ? 'mint' : 'red'}`}>
            <Icon name={notice.tone === 'ok' ? 'check' : 'alert'} size={16} />
            <span>{notice.text}</span>
        </div> : null}

        {pending.length ? <section className="ms-card">
            <div className="ms-card__head">
                <div>
                    <h2 className="ms-h2">طلبات تسجيل بانتظار قرارك</h2>
                    <div className="ms-muted ms-small">طلبات وصلت قبل ما نقفل التسجيل الذاتي. ما بيدخلوش قبل موافقتك، والمعلم مش بيشوف الطلبات دي</div>
                </div>
            </div>
            <div className="ms-requests">
                {pending.map((enrollment) => {
                    const student = state.users.find((user) => user.id === enrollment.studentId);
                    if (!student) return null;
                    return <div className="ms-request" key={enrollment.id}>
                        <Avatar name={student.name} photo={student.photo} size={42} />
                        <div className="ms-request__body">
                            <div className="ms-request__name">{student.name}</div>
                            <div className="ms-request__meta" dir="ltr">{student.email}</div>
                            <div className="ms-request__meta">
                                <span>الرقم الجامعي <bdi>{toAr(student.studentNo || '')}</bdi></span>
                                <span className="ms-dot">·</span>
                                <span>المعلم المطلوب: <b>{teacherOf(student.id) || '—'}</b></span>
                                <span className="ms-dot">·</span>
                                <span>تاريخ الطلب <bdi>{formatDate(enrollment.requestedAt)} — {formatTime(enrollment.requestedAt)}</bdi></span>
                            </div>
                        </div>
                        <div className="ms-request__actions">
                            <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" onClick={async () => {
                                const done = await approve(enrollment.id);
                                setNotice(done
                                    ? { tone: 'ok', text: `اتفعّل حساب ${student.name} ودخل المقرر.` }
                                    : { tone: 'bad', text: 'مفيش اتصال بالسيرفر — الطلب ما اتحفظش. جرّب تاني أول ما النت يرجع.' });
                            }}>
                                <Icon name="check" size={15} /> موافقة
                            </button>
                            <button type="button" className="ms-btn ms-btn--danger ms-btn--sm" onClick={() => {
                                setRejecting(rejecting === enrollment.id ? null : enrollment.id);
                                setReason('');
                            }}>
                                <Icon name="close" size={15} /> رفض
                            </button>
                        </div>
                        {rejecting === enrollment.id ? <div className="ms-reject">
                            <label className="ms-field">
                                <span>سبب الرفض (يُحفظ مع الطلب ويُبلَّغ به الطالب)</span>
                                <textarea value={reason} rows={2} placeholder="مثال: الرقم الجامعي غير مسجّل في كشوف الكلية"
                                    onChange={(event) => setReason(event.target.value)} />
                            </label>
                            <div className="ms-reject__actions">
                                <button type="button" className="ms-btn ms-btn--danger ms-btn--sm" onClick={async () => {
                                    if (!reason.trim()) return;
                                    const done = await reject(enrollment.id, reason.trim());
                                    if (!done) {
                                        setNotice({ tone: 'bad', text: 'مفيش اتصال بالسيرفر — الرفض ما اتحفظش. جرّب تاني أول ما النت يرجع.' });
                                        return;
                                    }
                                    setRejecting(null);
                                    setReason('');
                                    setNotice({ tone: 'ok', text: `اترفض طلب ${student.name}.` });
                                }}>تأكيد الرفض</button>
                                <button type="button" className="ms-btn ms-btn--ghost ms-btn--sm" onClick={() => { setRejecting(null); setReason(''); }}>إلغاء</button>
                            </div>
                        </div> : null}
                    </div>;
                })}
            </div>
        </section> : null}

        <section className="ms-card">
            <div className="ms-card__head ms-card__head--wrap">
                <div>
                    <h2 className="ms-h2">إضافة حساب</h2>
                    <div className="ms-muted ms-small">انت الوحيد اللي بيعمل حسابات المعلمين والطلاب والإدارة. الحساب بيتعمل مُفعّل، وصاحبه بيغيّر كلمة المرور أول دخول. حساب الإدارة بيشوف متابعة الأداء بس، ومش بيعمل حسابات ولا بيعدّل حاجة.</div>
                </div>
                <div className="ms-tabs" role="tablist">
                    <button type="button" role="tab" aria-selected={draft.role === 'student'} className={draft.role === 'student' ? 'is-active' : ''} onClick={() => switchRole('student')}>طالب</button>
                    <button type="button" role="tab" aria-selected={draft.role === 'teacher'} className={draft.role === 'teacher' ? 'is-active' : ''} onClick={() => switchRole('teacher')}>معلم</button>
                    <button type="button" role="tab" aria-selected={draft.role === 'staff'} className={draft.role === 'staff' ? 'is-active' : ''} onClick={() => switchRole('staff')}>إدارة</button>
                </div>
            </div>

            <div className="ms-form-grid">
                <label className="ms-field">
                    <span>الاسم بالكامل</span>
                    <input className={draftErrors.name ? 'is-error' : ''} value={draft.name} onChange={setField('name')}
                        placeholder={draft.role === 'teacher' ? 'اسم المعلم كما في السجلات' : draft.role === 'staff' ? 'اسم مسؤول الإدارة كما في السجلات' : 'اسم الطالب كما في السجلات'} />
                    {draftErrors.name ? <em className="ms-error">{draftErrors.name}</em> : null}
                </label>
                <label className="ms-field">
                    <span>البريد الإلكتروني</span>
                    <input className={draftErrors.email ? 'is-error' : ''} dir="ltr" value={draft.email} onChange={setField('email')} placeholder="name@std.asu.edu.eg" />
                    {draftErrors.email ? <em className="ms-error">{draftErrors.email}</em> : null}
                </label>
                <label className="ms-field">
                    <span>كلمة المرور المؤقتة</span>
                    <input className={draftErrors.password ? 'is-error' : ''} dir="ltr" value={draft.password} onChange={setField('password')} placeholder="٨ أحرف فيها حرف ورقم" autoComplete="new-password" />
                    {draftErrors.password ? <em className="ms-error">{draftErrors.password}</em> : null}
                </label>
                {draft.role === 'student' ? <>
                    <label className="ms-field">
                        <span>المعلم</span>
                        <select value={draftTeacherId} onChange={(event) => setDraft((current) => ({ ...current, teacherId: event.target.value }))}>
                            {!teachers.length ? <option value="">مفيش معلم لسه</option> : null}
                            {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
                        </select>
                    </label>
                    <label className="ms-field">
                        <span>الرقم الجامعي</span>
                        <input className={draftErrors.studentNo ? 'is-error' : ''} dir="ltr" inputMode="numeric" value={draft.studentNo} onChange={setField('studentNo')} placeholder="123456" />
                        {draftErrors.studentNo ? <em className="ms-error">{draftErrors.studentNo}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>المجموعة (اختياري)</span>
                        <input value={draft.group} onChange={setField('group')} placeholder="مثال: مجموعة ٣" />
                    </label>
                    <label className="ms-field">
                        <span>السنة الدراسية</span>
                        <select className={draftErrors.academicYear ? 'is-error' : ''} value={draft.academicYear ?? ''} onChange={(event) => setDraft((current) => ({ ...current, academicYear: event.target.value ? Number(event.target.value) : null }))}>
                            <option value="">لسه محددة</option>
                            <option value="1">السنة الأولى</option>
                            <option value="2">السنة الثانية</option>
                            <option value="3">السنة الثالثة</option>
                            <option value="4">السنة الرابعة</option>
                        </select>
                        {draftErrors.academicYear ? <em className="ms-error">{draftErrors.academicYear}</em> : null}
                    </label>
                </> : <>
                    <label className="ms-field">
                        <span>المسمى الوظيفي (اختياري)</span>
                        <input value={draft.title} onChange={setField('title')} placeholder="مثال: مدرس مساعد" />
                    </label>
                    <label className="ms-field">
                        <span>القسم (اختياري)</span>
                        <input value={draft.department} onChange={setField('department')} placeholder="مثال: نظم المعلومات" />
                    </label>
                </>}
                <label className="ms-field">
                    <span>الهاتف (اختياري)</span>
                    <input className={draftErrors.phone ? 'is-error' : ''} dir="ltr" inputMode="numeric" value={draft.phone} onChange={setField('phone')} placeholder="01xxxxxxxxx" />
                    {draftErrors.phone ? <em className="ms-error">{draftErrors.phone}</em> : null}
                </label>
            </div>

            <div className="ms-admin-save__actions">
                <button type="button" className="ms-btn ms-btn--primary" disabled={saving} onClick={submit}>
                    <Icon name="plus" size={15} /> {saving ? 'جاري الإنشاء…' : draft.role === 'teacher' ? 'إنشاء حساب معلم' : draft.role === 'staff' ? 'إنشاء حساب إدارة' : 'إنشاء حساب طالب'}
                </button>
            </div>
        </section>

        {decisions.length ? <section className="ms-card">
            <div className="ms-card__head">
                <div>
                    <h2 className="ms-h2">آخر قراراتك</h2>
                    <div className="ms-muted ms-small">الموافقات والرفوضات اللي انت عملتها</div>
                </div>
            </div>
            <ul className="ms-decisions">
                {decisions.map((decision) => {
                    const student = state.users.find((user) => user.id === decision.studentId);
                    return <li key={decision.id}>
                        <Icon name={decision.status === 'approved' ? 'check' : 'close'} size={14} />
                        <span>
                            {decision.status === 'approved' ? 'تم قبول' : 'تم رفض'} «{student?.name}»
                            {decision.decidedAt ? ` · ${formatDate(decision.decidedAt)}` : ''}
                            {decision.decisionNote ? ` · ${decision.decisionNote}` : ''}
                        </span>
                    </li>;
                })}
            </ul>
        </section> : null}

        <section className="ms-card ms-card--students">
            <div className="ms-card__head ms-card__head--wrap">
                <div>
                    <h2 className="ms-h2">كل الحسابات</h2>
                    <div className="ms-muted ms-small">{toAr(accounts.length)} حساب{query.trim() ? ` · بحث: «${query.trim()}»` : ''}</div>
                </div>
                <div className="ms-chips ms-chips--filter">
                    <label className="ms-search">
                        <Icon name="list" size={15} />
                        <input type="search" value={query} placeholder="ابحث بالاسم أو البريد أو الرقم الجامعي"
                            aria-label="بحث في الحسابات" onChange={(event) => setQuery(event.target.value)} />
                        {query ? <button type="button" className="ms-search__clear" aria-label="مسح البحث" onClick={() => setQuery('')}>×</button> : null}
                    </label>
                    <button type="button" className={`ms-filter ${filter === 'all' ? 'is-active' : ''}`} onClick={() => setFilter('all')}>الكل</button>
                    <button type="button" className={`ms-filter ${filter === 'teacher' ? 'is-active' : ''}`} onClick={() => setFilter('teacher')}>المعلمون</button>
                    <button type="button" className={`ms-filter ${filter === 'student' ? 'is-active' : ''}`} onClick={() => setFilter('student')}>الطلاب</button>
                    <button type="button" className={`ms-filter ${filter === 'staff' ? 'is-active' : ''}`} onClick={() => setFilter('staff')}>الإدارة</button>
                </div>
            </div>
            <div className="ms-table-wrap">
                <table className="ms-table ms-table--students">
                    <thead><tr><th>الحساب</th><th>الدور</th><th>الحالة</th><th>بيانات</th><th>إجراءات</th></tr></thead>
                    <tbody>
                        {accounts.map((account) => <tr key={account.id}>
                            <td>
                                <span className="ms-student-cell">
                                    <Avatar name={account.name} photo={account.photo} size={34} />
                                    <span>
                                        <b>{account.name}</b>
                                        <small dir="ltr">{account.email}</small>
                                    </span>
                                </span>
                            </td>
                            <td>{roleLabel(account.role)}</td>
                            <td><Pill tone={account.status === 'active' ? 'good' : account.status === 'pending' ? 'amber' : 'red'}>
                                {account.status === 'active' ? 'مُفعّل' : account.status === 'pending' ? 'بانتظار الموافقة' : account.status === 'inactive' ? 'موقوف' : 'مرفوض'}
                            </Pill></td>
                            <td className="ms-muted">
                                {account.role === 'student'
                                    ? <>
                                        {`${account.studentNo ? `الرقم الجامعي ${account.studentNo} · ` : ''}مع ${teacherOf(account.id) || 'بدون معلم'}`}
                                        <div style={{ marginTop: 6 }}>
                                            <label className="ms-small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                                <span>السنة الدراسية</span>
                                                <select
                                                    value={account.academicYear ?? ''}
                                                    aria-label={`السنة الدراسية لـ${account.name}`}
                                                    onChange={(event) => {
                                                        const value = event.target.value ? Number(event.target.value) : null;
                                                        void updateAccount({ accountId: account.id, academicYear: value }).then((result) => {
                                                            setNotice(result.ok
                                                                ? { tone: 'ok', text: value ? `السنة الدراسية لـ${account.name} بقت ${YEAR_NAMES[value]}.` : `اتشالت السنة الدراسية من ${account.name}.` }
                                                                : { tone: 'bad', text: result.error || 'مش قادرين نحفظ السنة.' });
                                                        });
                                                    }}>
                                                    <option value="">لسه محددة</option>
                                                    <option value="1">السنة الأولى</option>
                                                    <option value="2">السنة الثانية</option>
                                                    <option value="3">السنة الثالثة</option>
                                                    <option value="4">السنة الرابعة</option>
                                                </select>
                                            </label>
                                        </div>
                                    </>
                                    : account.role === 'teacher' ? (account.title || '—') : account.role === 'staff' ? 'متابعة الأداء' : '—'}
                            </td>
                            <td>
                                {account.id === me.id ? <span className="ms-muted ms-small">حسابك</span>
                                    : account.role === 'admin' ? <span className="ms-muted ms-small">—</span>
                                    : temp && temp.id === account.id ? <span className="ms-confirm-row">
                                        <span className="ms-temp-pass">
                                            <b dir="ltr">{temp.password}</b>
                                            <small>كلمة مرور مؤقتة لـ{temp.name} — تظهر مرة واحدة بس، وهو هيطلب منه يغيّرها أول دخول.</small>
                                        </span>
                                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setTemp(null)}>تم</button>
                                    </span>
                                    : confirming === account.id ? <span className="ms-confirm-row">
                                        <span className="ms-muted ms-small">{account.role === 'teacher'
                                            ? `حذف حساب المعلم ${account.name}؟ مقرره واختباراته ودروسه هيتشالوا معاه، ومش هينفع لو لسه عنده طلاب.`
                                            : account.role === 'staff'
                                                ? `حذف حساب الإدارة ${account.name}؟ الحساب هيتشال ومالوش أي أثر على المقررات أو الطلاب.`
                                                : `حذف ${account.name}؟ هيخرج من المقرر وتتشال محاولاته ونتايجه نهائياً.`}</span>
                                        <button type="button" className="ms-btn ms-btn--danger ms-btn--xs" onClick={async () => {
                                            const result = account.role === 'teacher'
                                                ? await deleteTeacher(account.id)
                                                : await deleteStudent(account.id);
                                            setConfirming(null);
                                            setNotice(result.ok
                                                ? { tone: 'ok', text: account.role === 'teacher'
                                                    ? `اتحذف حساب المعلم ${account.name} ومقرره.`
                                                    : `اتحذف ${account.name} وكل سجلاته.` }
                                                : { tone: 'bad', text: result.error || 'مش قادرين نحذف الحساب.' });
                                        }}>تأكيد الحذف</button>
                                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setConfirming(null)}>إلغاء</button>
                                    </span>
                                    : moving === account.id ? <span className="ms-confirm-row">
                                        <select value={moveTo} onChange={(event) => setMoveTo(event.target.value)} aria-label={`نقل ${account.name} لمعلم`}>
                                            <option value="">اختار المعلم الجديد</option>
                                            {teachers.filter((teacher) => teacher.name !== teacherOf(account.id)).map((teacher) =>
                                                <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
                                        </select>
                                        <button type="button" className="ms-btn ms-btn--primary ms-btn--xs" disabled={!moveTo}
                                            onClick={async () => {
                                                const result = await moveStudent(account.id, moveTo);
                                                setMoving(null);
                                                setMoveTo('');
                                                setNotice(result.ok
                                                    ? { tone: 'ok', text: `اتنقل ${account.name} لمجموعة ${teachers.find((t) => t.id === moveTo)?.name || 'المعلم الجديد'}.` }
                                                    : { tone: 'bad', text: result.error || 'مش قادرين ننقل الطالب.' });
                                            }}>تأكيد النقل</button>
                                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => { setMoving(null); setMoveTo(''); }}>إلغاء</button>
                                    </span>
                                    : <span className="ms-row-actions">
                                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs"
                                            aria-label={`كلمة مرور مؤقتة لـ${account.name}`} title={`كلمة مرور مؤقتة لـ${account.name}`}
                                            onClick={async () => {
                                                const result = await resetStudentPassword(account.id);
                                                if (result.ok && result.password) {
                                                    setTemp({ id: account.id, name: result.name || account.name, password: result.password });
                                                    setNotice(null);
                                                } else {
                                                    setNotice({ tone: 'bad', text: result.error || 'مش قادرين نعمل كلمة مرور مؤقتة.' });
                                                }
                                            }}>
                                            <Icon name="key" size={14} /> كلمة المرور
                                        </button>
                                        {account.role === 'student' ? <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs"
                                            aria-label={`نقل ${account.name} لمعلم تاني`} title={`نقل ${account.name} لمعلم تاني`}
                                            onClick={() => { setNotice(null); setTemp(null); setMoving(account.id); setMoveTo(''); }}>
                                            <Icon name="users" size={14} /> نقل
                                        </button> : null}
                                        {account.role === 'student' || account.role === 'teacher' || account.role === 'staff' ? <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs"
                                            aria-label={`حذف ${account.name}`} title={`حذف ${account.name}`}
                                            onClick={() => { setNotice(null); setTemp(null); setConfirming(account.id); }}>
                                            <Icon name="trash" size={14} /> حذف
                                        </button> : null}
                                        <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs"
                                            aria-label={account.status === 'inactive' ? `تفعيل ${account.name}` : `إيقاف ${account.name}`}
                                            title={account.status === 'inactive' ? `تفعيل ${account.name}` : `إيقاف ${account.name}`}
                                            onClick={async () => {
                                                const result = await setAccountActive(account.id, account.status === 'inactive');
                                                setNotice(result.ok
                                                    ? { tone: 'ok', text: account.status === 'inactive'
                                                        ? `اتفعّل حساب ${account.name} تاني.`
                                                        : `اتوقف حساب ${account.name} وخرج من أي جلسة مفتوحة.` }
                                                    : { tone: 'bad', text: result.error || 'مش قادرين نغيّر حالة الحساب.' });
                                            }}>
                                            <Icon name={account.status === 'inactive' ? 'check' : 'lock'} size={14} /> {account.status === 'inactive' ? 'تفعيل' : 'إيقاف'}
                                        </button>
                                    </span>}
                            </td>
                        </tr>)}
                        {!accounts.length ? <tr><td colSpan={5} className="ms-muted">مفيش حسابات في التصفية دي.</td></tr> : null}
                    </tbody>
                </table>
            </div>
        </section>
    </div>;
}
