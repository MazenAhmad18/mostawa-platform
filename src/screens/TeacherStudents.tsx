import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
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
    const { state, selectStudent, deleteStudent } = useStore();
    const [filter, setFilter] = useState('all');
    const [confirming, setConfirming] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [note, setNote] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
    const teacher = state.users.find((user) => user.id === state.sessionUserId);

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
    const visible = filter === 'all' ? rows : rows.filter((row) => row.verdict.tone === filter);

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة تحكم المعلم · مقرر قواعد البيانات"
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
                    <div className="ms-muted ms-small">{toAr(rows.length)} طالباً · اضغط على أي طالب لعرض درجاته ومحاولاته ونقاط ضعفه</div>
                </div>
                <div className="ms-chips">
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
                                {confirming === row.student.id ? <span className="ms-confirm-row">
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
                                </span> : <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs"
                                    aria-label={`حذف ${row.student.name}`} title={`حذف ${row.student.name} من المقرر`}
                                    onClick={() => { setNote(null); setConfirming(row.student.id); }}>
                                    <Icon name="trash" size={14} /> حذف
                                </button>}
                            </td>
                        </tr>)}
                        {!visible.length ? <tr><td colSpan={6} className="ms-muted">مفيش طلاب في التصفية دي.</td></tr> : null}
                    </tbody>
                </table>
            </div>
        </section>
    </div>;
}
