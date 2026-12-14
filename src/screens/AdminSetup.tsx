'use client';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Icon, Logo, PasswordInput } from '../ui';

type Errors = Record<string, string>;

export function AdminSetup() {
    const { setupAdmin, state, ready } = useStore();
    const router = useRouter();
    const [form, setForm] = useState({ name: 'مسؤول النظام', email: '', password: '', confirm: '' });
    const [errors, setErrors] = useState<Errors>({});
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);

    // If an admin already exists there is nothing to set up, so the page says so instead of
    // offering a form the server would refuse.
    useEffect(() => {
        let alive = true;
        fetch('/api/admin/setup', { cache: 'no-store' })
            .then((response) => response.json())
            .then((data) => { if (alive) setNeedsSetup(Boolean(data.needsSetup)); })
            .catch(() => { if (alive) setNeedsSetup(null); });
        return () => { alive = false; };
    }, []);

    const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => {
        const value = event.target.value;
        setForm((current) => ({ ...current, [key]: value }));
        setErrors((current) => ({ ...current, [key]: '' }));
        setError(null);
    };

    const submit = async () => {
        const next: Errors = {};
        if (!form.name.trim()) next.name = 'الاسم مطلوب';
        if (!form.email.trim()) next.email = 'البريد الإلكتروني مطلوب';
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'صيغة البريد غير صحيحة';
        if (form.password.length < 8) next.password = '٨ أحرف على الأقل';
        else if (!/[0-9]/.test(form.password) || !/[a-zA-Z]/.test(form.password)) next.password = 'حرف ورقم على الأقل';
        if (form.confirm !== form.password) next.confirm = 'كلمتا المرور غير متطابقتين';
        if (Object.keys(next).length) {
            setErrors(next);
            return;
        }
        setBusy(true);
        const result = await setupAdmin({ name: form.name.trim(), email: form.email.trim(), password: form.password });
        setBusy(false);
        if (!result.ok) {
            setErrors(result.errors || {});
            setError(result.error || 'مش قادرين نعمل حساب مسؤول النظام.');
            return;
        }
        router.replace('/admin');
    };

    const signedIn = ready && state.sessionUserId
        ? state.users.find((user) => user.id === state.sessionUserId)
        : null;

    return <div className="ms-page ms-page--auth">
        <div className="ms-auth">
            <div className="ms-auth__card" onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}>
                <div className="ms-auth__card-head">
                    <Logo size={34} />
                    <div>
                        <h1 className="ms-h2">حساب مسؤول النظام</h1>
                        <p className="ms-muted ms-small">أول حساب في المنصة، وبيتعمل مرة واحدة بس</p>
                    </div>
                </div>

                {signedIn ? <div className="ms-alert ms-alert--mint">
                    <Icon name="check" size={16} />
                    <span>انت داخل بالفعل بحساب {signedIn.name}. <Link to={signedIn.role === 'admin' ? '/admin' : signedIn.role === 'teacher' ? '/teacher' : '/student'}>روح للوحة</Link></span>
                </div> : null}

                {needsSetup === false ? <div className="ms-alert ms-alert--amber">
                    <Icon name="shield" size={16} />
                    <span>فيه حساب مسؤول نظام بالفعل، والصفحة دي مبتعملش حساب تاني. سجّل دخولك من <Link to="/login">شاشة الدخول</Link>.</span>
                </div> : null}

                <div className="ms-form-grid">
                    <label className="ms-field">
                        <span>اسم الحساب</span>
                        <input className={errors.name ? 'is-error' : ''} value={form.name} onChange={set('name')} placeholder="مسؤول النظام" />
                        {errors.name ? <em className="ms-error">{errors.name}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>البريد الإلكتروني</span>
                        <input className={errors.email ? 'is-error' : ''} dir="ltr" value={form.email} onChange={set('email')} placeholder="admin@mostawa.app" autoComplete="email" />
                        {errors.email ? <em className="ms-error">{errors.email}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>كلمة المرور</span>
                        <PasswordInput label="كلمة المرور" invalid={!!errors.password} value={form.password} onChange={set('password')} placeholder="٨ أحرف فيها حرف ورقم" autoComplete="new-password" />
                        {errors.password ? <em className="ms-error">{errors.password}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>تأكيد كلمة المرور</span>
                        <PasswordInput label="تأكيد كلمة المرور" invalid={!!errors.confirm} value={form.confirm} onChange={set('confirm')} placeholder="أعد كتابة كلمة المرور" autoComplete="new-password" />
                        {errors.confirm ? <em className="ms-error">{errors.confirm}</em> : null}
                    </label>
                </div>

                {error ? <div className="ms-alert ms-alert--red">
                    <Icon name="alert" size={16} />
                    <span>{error}</span>
                </div> : null}

                <button type="button" className="ms-btn ms-btn--primary ms-btn--block" disabled={busy || needsSetup === false} onClick={submit}>
                    {busy ? 'جاري الإنشاء…' : 'إنشاء الحساب والدخول'}
                </button>
                <div className="ms-auth__foot">عندك حساب؟ <Link to="/login">تسجيل الدخول</Link></div>
            </div>
            <div className="ms-auth__side">
                <div className="ms-eyebrow">أول تشغيل</div>
                <h2 className="ms-h2">حساب واحد بس</h2>
                <p className="ms-muted">المنصة بتسمح بحساب مسؤول نظام واحد. هو اللي بيعمل حسابات المعلمين والطلاب، والمعلم مبيقدرش يضيف طالب ولا يشيله. مسؤول النظام مالوش دعوة بالاختبارات ولا الدرجات.</p>
                <ul className="ms-list">
                    <li><Icon name="shield" size={16} /> الحساب بيتعمل مرة واحدة، وبعدها الصفحة دي مبتعملش حاجة.</li>
                    <li><Icon name="key" size={16} /> كلمة المرور ٨ أحرف على الأقل وفيها حرف ورقم.</li>
                </ul>
            </div>
        </div>
    </div>;
}
