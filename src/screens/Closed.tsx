'use client';
import React from 'react';
import { Link } from '../../components/nav';
import { Icon, Logo } from '../ui';

/**
 * Self-registration is closed: accounts are made by the system admin, so the old form (and the
 * teacher picker inside it) is gone. The route stays so an old bookmark or a cached link lands
 * somewhere that explains it instead of on a dead page.
 */
export function Closed() {
    return <div className="ms-page ms-page--auth">
        <div className="ms-card ms-card--center">
            <span className="ms-pending-icon"><Icon name="key" size={26} /></span>
            <h1 className="ms-h2">الحسابات بتتعمل عن طريق مسؤول النظام</h1>
            <p className="ms-muted">
                مفيش تسجيل ذاتي في النظام. مسؤول النظام هو اللي بيعمل حساب الطالب ويحطه في مجموعة معلمه،
                وبيوصلك بريد الدخول على بريدك الجامعي.
            </p>
            <p className="ms-muted">لو عندك حساب بالفعل، سجّل الدخول. ولو محتاج حساب، كلّم مسؤول النظام.</p>
            <div className="ms-pending-actions">
                <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
                <Link to="/" className="ms-btn ms-btn--outline">الصفحة الرئيسية</Link>
            </div>
        </div>
    </div>;
}
