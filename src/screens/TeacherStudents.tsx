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
    const { state, selectStudent } = useStore();
    const [filter, setFilter] = useState('all');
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
                    <thead><tr><th>الطالب</th><th>الوحدة الحالية</th><th>الدرجة</th><th>الحالة</th><th>أهم نقطة ضعف</th></tr></thead>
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
                        </tr>)}
                        {!visible.length ? <tr><td colSpan={5} className="ms-muted">مفيش طلاب في التصفية دي.</td></tr> : null}
                    </tbody>
                </table>
            </div>
        </section>
    </div>;
}
