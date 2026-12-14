import React, { useState } from 'react';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import { toAr } from '../logic';
import { Avatar, Icon, PasswordInput, PhotoPicker, Pill, SectionHead } from '../ui';

type Notice = { tone: 'ok' | 'bad'; text: string } | null;

export function Profile() {
    const { state, setPhoto, updateProfile, changePassword, ready } = useStore();
    const user = state.users.find((item) => item.id === state.sessionUserId);
    if (!ready) return <Loading label="جارٍ تحميل بياناتك…" />;

    const [form, setForm] = useState(() => ({
        name: user?.name || '',
        phone: user?.phone || '',
        studentNo: user?.studentNo || '',
        group: user?.group || '',
        title: user?.title || '',
        department: user?.department || '',
    }));
    // The signed-in user arrives after the first render, so the fields above start empty.
    // Fill them once the user is really here, and again only if a different user opens the page.
    const filledFor = React.useRef<string | null>(null);
    React.useEffect(() => {
        if (!user || filledFor.current === user.id) return;
        filledFor.current = user.id;
        setForm({
            name: user.name || '',
            phone: user.phone || '',
            studentNo: user.studentNo || '',
            group: user.group || '',
            title: user.title || '',
            department: user.department || '',
        });
    }, [user]);

    const [notice, setNotice] = useState<Notice>(null);
    const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
    const [pwNotice, setPwNotice] = useState<Notice>(null);

    if (!user) {
        return <div className="ms-page ms-page--narrow"><div className="ms-card ms-card--center">
            <h2 className="ms-h2">بياناتي تحتاج تسجيل الدخول</h2>
            <p className="ms-muted">سجّل دخولك عشان تعدّل بيانات حسابك.</p>
            <Link to="/login" className="ms-btn ms-btn--primary">تسجيل الدخول</Link>
        </div></div>;
    }

    const isTeacher = user.role === 'teacher';
    const isAdmin = user.role === 'admin';
    const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => {
        setForm((current) => ({ ...current, [key]: event.target.value }));
        setNotice(null);
    };

    const saveProfile = async () => {
        setNotice(null);
        setPwNotice(null);
        const name = form.name.trim();
        if (!name) return setNotice({ tone: 'bad', text: 'الاسم مطلوب.' });
        if (name.replace(/\s/g, '').length < 3) return setNotice({ tone: 'bad', text: 'الاسم لازم يكون ٣ أحرف على الأقل.' });
        if (!/^[\u0600-\u06FFa-zA-Z\s.\-']+$/.test(name)) return setNotice({ tone: 'bad', text: 'الاسم حروف فقط بدون أرقام (النقطة والشرطة مسموحين).' });
        const phone = form.phone.trim();
        if (phone && !/^[0-9]{10,15}$/.test(phone)) return setNotice({ tone: 'bad', text: 'رقم الهاتف أرقام فقط، من ١٠ إلى ١٥ رقماً.' });
        if (!isTeacher && !isAdmin) {
            const studentNo = form.studentNo.trim();
            if (!studentNo) return setNotice({ tone: 'bad', text: 'الرقم الجامعي مطلوب.' });
            const savedNo = (user.studentNo || '').trim();
            if (studentNo !== savedNo && !/^[0-9]{5,8}$/.test(studentNo)) return setNotice({ tone: 'bad', text: 'الرقم الجامعي لازم يكون من ٥ إلى ٨ أرقام.' });
            const taken = state.users.some((item) => item.id !== user.id && item.studentNo === studentNo);
            if (taken) return setNotice({ tone: 'bad', text: 'الرقم الجامعي مسجل لحساب تاني.' });
        }
        const saved = await updateProfile(user.id, isTeacher
            ? { name, phone, title: form.title.trim(), department: form.department.trim() }
            : isAdmin ? { name, phone }
            : { name, phone, studentNo: form.studentNo.trim(), group: form.group.trim() });
        if (!saved) {
            setNotice({ tone: 'bad', text: 'مفيش اتصال بالسيرفر — بياناتك ما اتحفظتش. جرّب تاني أول ما النت يرجع.' });
            return;
        }
        setNotice({ tone: 'ok', text: 'تم حفظ بياناتك، والاسم الجديد ظهر في الهيدر وكل الصفحات.' });
    };

    const savePassword = async () => {
        setNotice(null);
        setPwNotice(null);
        if (!pw.current) return setPwNotice({ tone: 'bad', text: 'اكتب كلمة المرور الحالية.' });
        if (pw.next.length < 8) return setPwNotice({ tone: 'bad', text: 'كلمة المرور الجديدة ٨ أحرف على الأقل.' });
        if (!/[0-9]/.test(pw.next) || !/[a-zA-Z]/.test(pw.next)) return setPwNotice({ tone: 'bad', text: 'كلمة المرور الجديدة لازم فيها حرف ورقم.' });
        if (pw.next !== pw.confirm) return setPwNotice({ tone: 'bad', text: 'كلمتا المرور الجديدتان غير متطابقتين.' });
        if (pw.next === pw.current) return setPwNotice({ tone: 'bad', text: 'كلمة المرور الجديدة لازم تختلف عن الحالية.' });
        const result = await changePassword(user.id, pw.current, pw.next);
        if (!result.ok) return setPwNotice({ tone: 'bad', text: result.error || 'مش قادرين نغيّر كلمة المرور.' });
        setPw({ current: '', next: '', confirm: '' });
        setPwNotice({ tone: 'ok', text: 'تم تغيير كلمة المرور. استخدمها في تسجيل الدخول الجاي.' });
    };

    return <div className="ms-page">
        <SectionHead
            eyebrow={isAdmin ? 'حساب مسؤول النظام' : isTeacher ? 'حساب المعلم' : 'حساب الطالب'}
            title="بياناتي"
            aside={<div className="ms-head-actions">
                <Pill tone={user.status === 'active' ? 'good' : 'amber'} icon={user.status === 'active' ? 'check' : 'clock'}>
                    {user.status === 'active' ? 'حساب مُفعّل' : 'بانتظار الموافقة'}
                </Pill>
                <Link to={isAdmin ? '/admin' : isTeacher ? '/teacher' : '/student'} className="ms-btn ms-btn--outline ms-btn--sm">
                    <Icon name="right" size={15} /> رجوع للوحة
                </Link>
            </div>}
        />

        <div className="ms-split ms-split--profile">
            <section className="ms-card">
                <h2 className="ms-h2">البيانات الأساسية</h2>
                <div className="ms-profile__head">
                    <Avatar name={user.name} photo={user.photo} size={54} />
                    <div>
                        <b>{user.name}</b>
                        <div className="ms-muted ms-small" dir="ltr">{user.email}</div>
                    </div>
                </div>
                <div className="ms-form">
                    <label className="ms-field ms-field--wide">
                        <span>الاسم الكامل</span>
                        <input type="text" value={form.name} onChange={set('name')} />
                    </label>
                    <label className="ms-field">
                        <span>البريد الإلكتروني (اسم الدخول — غير قابل للتعديل)</span>
                        <input type="email" value={user.email} readOnly disabled />
                    </label>
                    <label className="ms-field">
                        <span>رقم الهاتف</span>
                        <input type="text" value={form.phone} onChange={set('phone')} placeholder="01xxxxxxxxx" dir="ltr" inputMode="numeric" />
                    </label>
                    {isAdmin ? null : isTeacher ? <>
                        <label className="ms-field">
                            <span>الدرجة العلمية</span>
                            <input type="text" value={form.title} onChange={set('title')} placeholder="مثال: أستاذ مساعد" />
                        </label>
                        <label className="ms-field">
                            <span>القسم</span>
                            <input type="text" value={form.department} onChange={set('department')} placeholder="مثال: قسم نظم المعلومات" />
                        </label>
                    </> : <>
                        <label className="ms-field">
                            <span>الرقم الجامعي</span>
                            <input type="text" value={form.studentNo} onChange={set('studentNo')} dir="ltr" inputMode="numeric" />
                        </label>
                        <label className="ms-field">
                            <span>المجموعة / السكشن</span>
                            <input type="text" value={form.group} onChange={set('group')} placeholder="مثال: المجموعة أ" />
                        </label>
                    </>}
                </div>
                {notice ? <div className={`ms-alert ${notice.tone === 'ok' ? 'ms-alert--mint' : 'ms-alert--red'}`}>
                    <Icon name={notice.tone === 'ok' ? 'check' : 'alert'} size={15} />
                    <span>{notice.text}</span>
                </div> : null}
                <div className="ms-profile__actions">
                    <button type="button" className="ms-btn ms-btn--primary ms-btn--sm" onClick={saveProfile}>
                        <Icon name="check" size={15} /> حفظ البيانات
                    </button>
                </div>
            </section>

            <aside className="ms-side">
                <div className="ms-card">
                    <h2 className="ms-h2">الصورة الشخصية</h2>
                    <PhotoPicker name={user.name} photo={user.photo} onChange={(photo) => setPhoto(user.id, photo)} />
                    <div className="ms-muted ms-small ms-photo__note">
                        الصورة بتظهر في الهيدر، وفي لوحة المعلم وقائمة الطلاب لو كنت طالب.
                    </div>
                </div>

                <div className="ms-card">
                    <h2 className="ms-h2">تغيير كلمة المرور</h2>
                    <div className="ms-form">
                        <label className="ms-field ms-field--wide">
                            <span>كلمة المرور الحالية</span>
                            <PasswordInput label="كلمة المرور الحالية" value={pw.current} onChange={(event) => { setPw({ ...pw, current: event.target.value }); setPwNotice(null); }} autoComplete="current-password" />
                        </label>
                        <label className="ms-field ms-field--wide">
                            <span>كلمة المرور الجديدة</span>
                            <PasswordInput label="كلمة المرور الجديدة" value={pw.next} onChange={(event) => { setPw({ ...pw, next: event.target.value }); setPwNotice(null); }} autoComplete="new-password" placeholder="٨ أحرف فيها حرف ورقم" />
                        </label>
                        <label className="ms-field ms-field--wide">
                            <span>تأكيد كلمة المرور الجديدة</span>
                            <PasswordInput label="تأكيد كلمة المرور الجديدة" value={pw.confirm} onChange={(event) => { setPw({ ...pw, confirm: event.target.value }); setPwNotice(null); }} autoComplete="new-password" />
                        </label>
                    </div>
                    {pwNotice ? <div className={`ms-alert ${pwNotice.tone === 'ok' ? 'ms-alert--mint' : 'ms-alert--red'}`}>
                        <Icon name={pwNotice.tone === 'ok' ? 'check' : 'alert'} size={15} />
                        <span>{pwNotice.text}</span>
                    </div> : null}
                    <button type="button" className="ms-btn ms-btn--soft ms-btn--block ms-btn--sm" onClick={savePassword}>
                        <Icon name="key" size={15} /> تحديث كلمة المرور
                    </button>
                    <div className="ms-muted ms-small ms-photo__note">كلمة المرور محفوظة على السيرفر كبصمة مشفّرة (scrypt مع مفتاح عشوائي لكل حساب) — مفيش حد، ولا المعلم، يقدر يقرأها أو يعرضها.</div>
                </div>
            </aside>
        </div>
    </div>;
}
