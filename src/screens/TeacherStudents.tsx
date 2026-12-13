import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import {
    approvedStudents, averageScore, currentUnit, pendingEnrollments, pct, studentWeakPoints, toAr,
} from '../logic';
import { Avatar, Icon, Pill, SectionHead } from '../ui';

const filters = [
    { key: 'all', label: 'الكل' },
    { key: 'good', label: 'متفوق' },
    { key: 'ok', label: 'منتظم' },
    { key: 'warn', label: 'يحتاج متابعة' },
    { key: 'bad', label: 'متعثر' },
];

export function TeacherStudents() {
    const { state, selectStudent, deleteStudent, resetStudentPassword, ready } = useStore();
    const [filter, setFilter] = useState('all');
    const [query, setQuery] = useState('');
    const [confirming, setConfirming] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
    const [resetting, setResetting] = useState<string | null>(null);
    const [tempPassword, setTempPassword] = useState<{ studentId: string; name: string; password: string } | null>(null);
    const teacher = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل قائمة الطلاب…" />;

    if (!teacher || teacher.role !== 'teacher') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">سجّل دخولك كمعلم</h2>
            <p className="ms-muted">قائمة الطلاب بتظهر بعد تسجيل الدخول بحساب معلم.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const pending = pendingEnrollments(state);
    const rows = approvedStudents(state).map((student) => {
        const avg = averageScore(state, student.id);
        const verdict = avg === null ? { label: 'لم يبدأ', tone: 'ok' as const } : avg >= 85 ? { label: 'متفوق', tone: 'good' as const } : avg >= 70 ? { label: 'منتظم', tone: 'ok' as const } : avg >= 55 ? { label: 'يحتاج متابعة', tone: 'warn' as const } : { label: 'متعثر', tone: 'bad' as const };
        const points = studentWeakPoints(state, student.id);
        return { student, avg, verdict, topWeak: points[0]?.topic || '—' };
    }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
    const needle = query.trim().toLowerCase();
    const visible = rows.filter((row) => {
        const matchesState = filter === 'all' || row.verdict.tone === filter;
        const matchesQuery = !needle
            || row.student.name.toLowerCase().includes(needle)
            || row.student.email.toLowerCase().includes(needle)
            || (row.student.studentNo || '').includes(needle);
        return matchesState && matchesQuery;
    });

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة تحكم المعلم · مقرر تحليل وتصميم نظم المعلومات"
            title="طلابي"
            aside={<div className="ms-head-actions">
                <Link to="/teacher/students/requests" className="ms-btn ms-btn--primary ms-btn--sm">
                    <Icon name="users" size={15} /> طلبات التسجيل ({toAr(pending.length)})
                </Link>
                <Link to="/teacher" className="ms-btn ms-btn--outline ms-btn--sm">
                    <Icon name="right" size={15} /> لوحة الأداء
                </Link>
            </div>}
        />

        {note ? <div className={`ms-alert ms-alert--${note.tone === 'ok' ? 'mint' : 'red'}`}>
            <Icon name={note.tone === 'ok' ? 'check' : 'alert'} size={16} />
            <span>{note.text}</span>
        </div> : null}

        <section className="ms-card ms-card--students">
            <div className="ms-card__head ms-card__head--wrap">
                <div>
                    <h2 className="ms-h2">قائمة الطلاب المفعّلين</h2>
                    <div className="ms-muted ms-small">
                        {toAr(visible.length)} من {toAr(rows.length)} طالباً{query.trim() ? ` · بحث: «${query.trim()}»` : ''} · اضغط على أي طالب لعرض درجاته ومحاولاته ونقاط ضعفه
                    </div>
                </div>
                <div className="ms-chips ms-chips--filter">
                    <label className="ms-search">
                        <Icon name="list" size={15} />
                        <input type="search" value={query} placeholder="ابحث بالاسم أو البريد أو الرقم الجامعي"
                            aria-label="بحث في الطلاب" onChange={(event) => setQuery(event.target.value)} />
                        {query ? <button type="button" className="ms-search__clear" aria-label="مسح البحث" onClick={() => setQuery('')}>×</button> : null}
                    </label>
                    {filters.map((item) => <button type="button" key={item.key}
                        className={`ms-filter ${filter === item.key ? 'is-active' : ''}`} onClick={() => setFilter(item.key)}>
                        {item.label}
                    </button>)}
                </div>
            </div>
            <div className="ms-table-wrap">
                <table className="ms-table ms-table--students">
                    <thead><tr><th>الطالب</th><th>الوحدة الحالية</th><th>الدرجة</th><th>الحالة</th><th>أهم نقطة ضعف</th><th>إجراءات</th></tr></thead>
                    <tbody>
                        {visible.map((row) => <tr key={row.student.id}>
                            <td>
                                <Link to="/teacher/student" className="ms-student-cell" onClick={() => selectStudent(row.student.id)}>
                                    <Avatar name={row.student.name} photo={row.student.photo} size={34} />
                                    <span>
                                        <b>{row.student.name}</b>
                                        <small dir="ltr">{row.student.email}</small>
                                    </span>
                                </Link>
                            </td>
                            <td>الوحدة {toAr(currentUnit(state, row.student.id))}</td>
                            <td>{row.avg === null ? '—' : pct(row.avg)}</td>
                            <td><Pill tone={row.verdict.tone === 'good' ? 'good' : row.verdict.tone === 'ok' ? 'mint' : row.verdict.tone === 'warn' ? 'amber' : 'red'}>{row.verdict.label}</Pill></td>
                            <td className="ms-muted">{row.topWeak}</td>
                            <td>
                                {tempPassword && tempPassword.studentId === row.student.id ? <span className="ms-confirm-row">
                                    <span className="ms-temp-pass">
                                        <b dir="ltr">{tempPassword.password}</b>
                                        <small>كلمة مرور مؤقتة لـ{tempPassword.name} — تظهر مرة واحدة بس. انسخها وسلّمها له، وهيطلب منه يغيّرها أول دخول.</small>
                                    </span>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setTempPassword(null)}>تم</button>
                                </span> : confirming === row.student.id ? <span className="ms-confirm-row">
                                    <span className="ms-muted ms-small">حذف {row.student.name}؟ هيخرج من المقرر وتتشال محاولاته ونتايجه نهائياً.</span>
                                    <button type="button" className="ms-btn ms-btn--danger ms-btn--xs" disabled={busyId === row.student.id}
                                        onClick={async () => {
                                            setBusyId(row.student.id);
                                            const result = await deleteStudent(row.student.id);
                                            setBusyId(null);
                                            setConfirming(null);
                                            setNote(result.ok
                                                ? { tone: 'ok', text: `تم حذف ${row.student.name} وكل سجلاته من المقرر.` }
                                                : { tone: 'bad', text: result.error || 'مش قادرين نحذف الطالب.' });
                                        }}>
                                        <Icon name="trash" size={14} /> {busyId === row.student.id ? 'جاري الحذف…' : 'تأكيد الحذف'}
                                    </button>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" disabled={busyId === row.student.id}
                                        onClick={() => setConfirming(null)}>إلغاء</button>
                                </span> : resetting === row.student.id ? <span className="ms-confirm-row">
                                    <span className="ms-muted ms-small">كلمة مرور مؤقتة لـ{row.student.name}؟ هتظهر لك مرة واحدة، وهو هيتطلب منه يغيّرها أول دخول.</span>
                                    <button type="button" className="ms-btn ms-btn--primary ms-btn--xs"
                                        onClick={async () => {
                                            const result = await resetStudentPassword(row.student.id);
                                            setResetting(null);
                                            if (result.ok && result.password) {
                                                setTempPassword({ studentId: row.student.id, name: result.name || row.student.name, password: result.password });
                                                setNote(null);
                                            } else {
                                                setNote({ tone: 'bad', text: result.error || 'مش قادرين نعمل كلمة مرور مؤقتة.' });
                                            }
                                        }}>
                                        <Icon name="key" size={14} /> توليد
                                    </button>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => setResetting(null)}>إلغاء</button>
                                </span> : <span className="ms-row-actions">
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs"
                                        aria-label={`كلمة مرور مؤقتة لـ${row.student.name}`} title={`كلمة مرور مؤقتة لـ${row.student.name}`}
                                        onClick={() => { setNote(null); setTempPassword(null); setConfirming(null); setResetting(row.student.id); }}>
                                        <Icon name="key" size={14} /> كلمة المرور
                                    </button>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs"
                                        aria-label={`حذف ${row.student.name}`} title={`حذف ${row.student.name} من المقرر`}
                                        onClick={() => { setNote(null); setTempPassword(null); setResetting(null); setConfirming(row.student.id); }}>
                                        <Icon name="trash" size={14} /> حذف
                                    </button>
                                </span>}
                            </td>
                        </tr>)}
                        {!visible.length ? <tr><td colSpan={6} className="ms-muted">مفيش طلاب في التصفية دي.</td></tr> : null}
                    </tbody>
                </table>
            </div>
        </section>
    </div>;
}
