'use client';
import React, { useState } from 'react';
import { useStore } from '@/src/store';
import { Icon, Logo, PasswordInput } from '@/src/ui';

// Shown instead of the app when a teacher has reset this student's password.
export function ForcePasswordChange() {
    const { state, changePassword, logout } = useStore();
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const user = state.users.find((item) => item.id === state.sessionUserId);

    const submit = async () => {
        setError(null);
        if (next.length < 8) return setError('كلمة المرور الجديدة ٨ أحرف على الأقل.');
        if (!/[0-9]/.test(next) || !/[a-zA-Z]/.test(next)) return setError('كلمة المرور الجديدة لازم فيها حرف ورقم.');
        if (next !== confirm) return setError('كلمتا المرور غير متطابقتين.');
        setBusy(true);
        const result = await changePassword(state.sessionUserId || '', '', next);
        setBusy(false);
        if (!result.ok) setError(result.error || 'مش قادرين نغيّر كلمة المرور.');
    };

    return <div className="ms-app" data-theme={state.theme} dir="rtl" lang="ar">
        <main className="ms-main">
            <div className="ms-page ms-page--narrow">
                <div className="ms-auth">
                    <div className="ms-auth__card" onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}>
                        <div className="ms-auth__card-head">
                            <Logo size={34} />
                            <div>
                                <h1 className="ms-h2">اختار كلمة مرور جديدة</h1>
                                <p className="ms-muted ms-small">
                                    مسؤول النظام عمل لك كلمة مرور مؤقتة. قبل ما تكمل، اختار كلمة مرور خاصة بيك.
                                </p>
                            </div>
                        </div>
                        <label className="ms-field">
                            <span>كلمة المرور الجديدة</span>
                            <div className="ms-field__box">
                                <Icon name="key" size={16} />
                                <PasswordInput label="كلمة المرور الجديدة" value={next} onChange={(event) => setNext(event.target.value)} placeholder="٨ أحرف فيها حرف ورقم" autoComplete="new-password" />
                            </div>
                        </label>
                        <label className="ms-field">
                            <span>تأكيد كلمة المرور</span>
                            <div className="ms-field__box">
                                <Icon name="key" size={16} />
                                <PasswordInput label="تأكيد كلمة المرور" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="أعد كتابة كلمة المرور" autoComplete="new-password" />
                            </div>
                        </label>
                        {error ? <div className="ms-alert ms-alert--red"><Icon name="alert" size={16} /><span>{error}</span></div> : null}
                        <button type="button" className="ms-btn ms-btn--primary ms-btn--block" disabled={busy} onClick={submit}>
                            {busy ? 'جاري الحفظ…' : 'حفظ كلمة المرور والمتابعة'}
                        </button>
                        <div className="ms-auth__foot">
                            <span className="ms-muted ms-small">{user?.name}</span>
                            <button type="button" className="ms-linkish" onClick={() => { void logout(); }}>خروج</button>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    </div>;
}
