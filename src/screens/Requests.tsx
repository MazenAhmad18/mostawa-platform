import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import { approvedStudents, formatDate, formatTime, pendingEnrollments, recentDecisions, toAr } from '../logic';
import { Avatar, Icon, SectionHead } from '../ui';

export function Requests() {
    const { state, approve, reject, ready } = useStore();
    const [rejecting, setRejecting] = useState<string | null>(null);
    const [reason, setReason] = useState('');
    const [reasonError, setReasonError] = useState('');

    const teacher = state.users.find((user) => user.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل طلبات الالتحاق…" />;
    if (!teacher || teacher.role !== 'teacher') {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">شاشة الموافقة للمعلم</h2>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const pending = pendingEnrollments(state);
    const decisions = recentDecisions(state);
    const approved = approvedStudents(state);

    const submitReject = (enrollmentId: string) => {
        if (!reason.trim()) {
            setReasonError('سبب الرفض مطلوب ليُبلَّغ الطالب به');
            return;
        }
        reject(enrollmentId, reason.trim());
        setRejecting(null);
        setReason('');
        setReasonError('');
    };

    return <div className="ms-page">
        <SectionHead
            eyebrow="لوحة المعلم · إدارة الالتحاق"
            title="طلبات التسجيل بانتظار الموافقة"
            aside={<div className="ms-head-actions">
                <span className="ms-pill ms-pill--amber"><Icon name="clock" size={14} /> {toAr(pending.length)} طلبات جديدة</span>
                <Link to="/teacher" className="ms-btn ms-btn--outline ms-btn--sm">رجوع للوحة</Link>
            </div>}
        />

        <div className="ms-split ms-split--requests">
            <section className="ms-card">
                <div className="ms-card__head">
                    <div>
                        <h2 className="ms-h2">الطلبات المعلّقة</h2>
                        <div className="ms-muted ms-small">الطالب لا يستطيع الدخول قبل الموافقة</div>
                    </div>
                </div>
                <div className="ms-requests">
                    {pending.map((enrollment) => {
                        const student = state.users.find((user) => user.id === enrollment.studentId);
                        if (!student) return null;
                        const isRejecting = rejecting === enrollment.id;
                        return <div className="ms-request" key={enrollment.id}>
                            <Avatar name={student.name} photo={student.photo} size={42} />
                            <div className="ms-request__body">
                                <div className="ms-request__name">{student.name}</div>
                                <div className="ms-request__meta" dir="ltr">{student.email}</div>
                                <div className="ms-request__meta">
                                    <span>الرقم الجامعي <bdi>{toAr(student.studentNo || '')}</bdi></span>
                                    <span className="ms-dot">·</span>
                                    <span>تاريخ الطلب <bdi>{formatDate(enrollment.requestedAt)} — {formatTime(enrollment.requestedAt)}</bdi></span>
                                </div>
                            </div>
                            <div className="ms-request__actions">
                                <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" onClick={() => approve(enrollment.id)}>
                                    <Icon name="check" size={15} /> موافقة
                                </button>
                                <button type="button" className="ms-btn ms-btn--danger ms-btn--sm" onClick={() => { setRejecting(isRejecting ? null : enrollment.id); setReason(''); setReasonError(''); }}>
                                    <Icon name="close" size={15} /> رفض
                                </button>
                            </div>
                            {isRejecting ? <div className="ms-reject">
                                <label className="ms-field">
                                    <span>سبب الرفض (يُحفظ مع الطلب ويُبلَّغ به الطالب)</span>
                                    <textarea value={reason} onChange={(event) => { setReason(event.target.value); setReasonError(''); }} rows={2} placeholder="مثال: الرقم الجامعي غير مسجّل في كشوف الكلية" />
                                    {reasonError ? <em className="ms-error">{reasonError}</em> : null}
                                </label>
                                <div className="ms-reject__actions">
                                    <button type="button" className="ms-btn ms-btn--danger ms-btn--sm" onClick={() => submitReject(enrollment.id)}>تأكيد الرفض</button>
                                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--sm" onClick={() => { setRejecting(null); setReason(''); setReasonError(''); }}>إلغاء</button>
                                </div>
                            </div> : null}
                        </div>;
                    })}
                    {!pending.length ? <div className="ms-empty">مفيش طلبات معلّقة حالياً. كل الطلبات تم البت فيها.</div> : null}
                </div>
                <div className="ms-note ms-note--soft">
                    <Icon name="shield" size={15} />
                    <span>كل قرار يُسجَّل باسم المعلم وتاريخه في جدول الالتحاق. الموافقة تحوّل حالة الطالب إلى «مُفعّل» ويستطيع الدخول وبدء أول اختبار.</span>
                </div>
            </section>

            <aside className="ms-side">
                <div className="ms-card">
                    <h2 className="ms-h2">إحصائية الالتحاق</h2>
                    <div className="ms-mini-stats">
                        <div className="ms-mini"><span>مُفعّلون</span><b>{toAr(approved.length)}</b></div>
                        <div className="ms-mini"><span>بانتظار</span><b className="ms-tone-amber">{toAr(pending.length)}</b></div>
                    </div>
                    <div className="ms-divider" />
                    <div className="ms-subhead">آخر قرارات اتخذتها</div>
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
                        {!decisions.length ? <li className="ms-muted">لا توجد قرارات مسجّلة بعد.</li> : null}
                    </ul>
                </div>
            </aside>
        </div>
    </div>;
}
