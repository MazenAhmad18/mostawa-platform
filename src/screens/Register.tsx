import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Icon, Logo, PasswordInput } from '../ui';

export function Register() {
    const { register } = useStore();
    const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '', studentNo: '', phone: '' });
    const [terms, setTerms] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [done, setDone] = useState(false);

    const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => {
        setForm((current) => ({ ...current, [key]: event.target.value }));
        setErrors((current) => ({ ...current, [key]: '' }));
    };

    const submit = async () => {
        const nextErrors: Record<string, string> = {};
        if (!form.name.trim()) nextErrors.name = 'الاسم مطلوب';
        else if (form.name.trim().replace(/\s/g, '').length < 3) nextErrors.name = '٣ أحرف على الأقل';
        if (!form.email.trim()) nextErrors.email = 'البريد الإلكتروني مطلوب';
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) nextErrors.email = 'صيغة البريد غير صحيحة';
        if (!form.password) nextErrors.password = 'كلمة المرور مطلوبة';
        else if (form.password.length < 8) nextErrors.password = '٨ أحرف على الأقل';
        else if (!/[0-9]/.test(form.password) || !/[a-zA-Z]/.test(form.password)) nextErrors.password = 'حرف ورقم على الأقل';
        if (form.confirm !== form.password) nextErrors.confirm = 'كلمتا المرور غير متطابقتين';
        if (!form.studentNo.trim()) nextErrors.studentNo = 'الرقم الجامعي مطلوب';
        else if (!/^[0-9]{5,6}$/.test(form.studentNo.trim())) nextErrors.studentNo = 'الرقم الجامعي لازم يكون من ٥ إلى ٦ أرقام';
        if (form.phone && !/^[0-9]{10,15}$/.test(form.phone.trim())) nextErrors.phone = 'أرقام فقط، ١٠ أرقام على الأقل';
        if (!terms) nextErrors.terms = 'يجب الموافقة على سياسة الاستخدام';

        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors);
            return;
        }

        const result = await register({ name: form.name, email: form.email, password: form.password, studentNo: form.studentNo, phone: form.phone });
        if (result.ok) {
            setDone(true);
        } else {
            setErrors(result.errors);
        }
    };

    if (done) {
        return <div className="ms-page ms-page--auth">
            <div className="ms-card ms-card--center ms-card--pending">
                <span className="ms-pending-icon"><Icon name="clock" size={26} /></span>
                <h1 className="ms-h2">تم إنشاء الحساب — بانتظار موافقة المعلم</h1>
                <p className="ms-muted">
                    حسابك محفوظ بحالة «بانتظار الموافقة». أول ما يوافق معلم المقرر عليه يتحوّل إلى «مُفعّل» وتقدر تدخل
                    وتاخد أول اختبار. التسجيل مش فاشل، بس محتاج قرار المعلم.
                </p>
                <div className="ms-pending-steps">
                    <div><span>١</span> طلبك وصل إلى لوحة المعلم</div>
                    <div><span>٢</span> المعلم يوافق أو يرفض (مع سبب)</div>
                    <div><span>٣</span> تدخل وتاخد الاختبار الأول</div>
                </div>
                <div className="ms-pending-actions">
                    <Link to="/login" className="ms-btn ms-btn--primary">الذهاب إلى تسجيل الدخول</Link>
                    <Link to="/" className="ms-btn ms-btn--outline">الصفحة الرئيسية</Link>
                </div>
                <div className="ms-note ms-note--soft">
                    <Icon name="eye" size={15} />
                    <span>لو عايز تشوف شاشة الموافقة من ناحية المعلم: ادخل بحساب المعلم من بيانات التجربة في شاشة الدخول.</span>
                </div>
            </div>
        </div>;
    }

    return <div className="ms-page ms-page--auth">
        <div className="ms-auth ms-auth--wide">
            <div className="ms-auth__side">
                <div className="ms-eyebrow">إنشاء حساب جديد</div>
                <h2 className="ms-h2">التسجيل مش تفعيل</h2>
                <p className="ms-muted">بعد التسجيل يفضل الحساب «بانتظار الموافقة» لحد ما المعلم يقرر، وبعدها بس تقدر تدخل المنصة.</p>
                <ul className="ms-list">
                    <li><Icon name="mail" size={16} /> البريد الإلكتروني والرقم الجامعي ما يتكرروش في قاعدة البيانات.</li>
                    <li><Icon name="key" size={16} /> كلمة المرور ٨ أحرف على الأقل وفيها حرف ورقم.</li>
                    <li><Icon name="file" size={16} /> الرقم الجامعي بيربط حسابك بسجلات الكلية.</li>
                </ul>
            </div>

            <div className="ms-auth__card" onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}>
                <div className="ms-auth__card-head">
                    <Logo size={34} />
                    <div>
                        <h1 className="ms-h2">إنشاء حساب</h1>
                        <p className="ms-muted ms-small">حساب الطالب يفتح بعد موافقة المعلم</p>
                    </div>
                </div>

                <div className="ms-form-grid">
                    <label className="ms-field">
                        <span>الاسم الكامل *</span>
                        <input className={errors.name ? 'is-error' : ''} value={form.name} onChange={set('name')} placeholder="الاسم كما في السجلات" />
                        {errors.name ? <em className="ms-error">{errors.name}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>البريد الإلكتروني *</span>
                        <input className={errors.email ? 'is-error' : ''} value={form.email} onChange={set('email')} placeholder="name@std.asu.edu.eg" dir="ltr" />
                        {errors.email ? <em className="ms-error">{errors.email}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>الرقم الجامعي *</span>
                        <input className={errors.studentNo ? 'is-error' : ''} value={form.studentNo} onChange={set('studentNo')} placeholder="٢٠٢٤٠١٢٣" dir="ltr" inputMode="numeric" />
                        {errors.studentNo ? <em className="ms-error">{errors.studentNo}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>رقم الهاتف (اختياري)</span>
                        <input className={errors.phone ? 'is-error' : ''} value={form.phone} onChange={set('phone')} placeholder="01xxxxxxxxx" dir="ltr" inputMode="numeric" />
                        {errors.phone ? <em className="ms-error">{errors.phone}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>كلمة المرور *</span>
                        <PasswordInput label="كلمة المرور" invalid={!!errors.password} value={form.password} onChange={set('password')} placeholder="٨ أحرف فيها حرف ورقم" autoComplete="new-password" />
                        {errors.password ? <em className="ms-error">{errors.password}</em> : null}
                    </label>
                    <label className="ms-field">
                        <span>تأكيد كلمة المرور *</span>
                        <PasswordInput label="تأكيد كلمة المرور" invalid={!!errors.confirm} value={form.confirm} onChange={set('confirm')} placeholder="أعد كتابة كلمة المرور" autoComplete="new-password" />
                        {errors.confirm ? <em className="ms-error">{errors.confirm}</em> : null}
                    </label>
                </div>

                <label className="ms-check ms-check--terms">
                    <input type="checkbox" checked={terms} onChange={(event) => { setTerms(event.target.checked); setErrors((current) => ({ ...current, terms: '' })); }} />
                    أوافق على سياسة الاستخدام وحفظ بياناتي لأغراض المتابعة الأكاديمية
                </label>
                {errors.terms ? <em className="ms-error">{errors.terms}</em> : null}

                <button type="button" className="ms-btn ms-btn--primary ms-btn--block" onClick={submit}>إنشاء الحساب</button>
                <div className="ms-auth__foot">عندك حساب؟ <Link to="/login">تسجيل الدخول</Link></div>
            </div>
        </div>
    </div>;
}
