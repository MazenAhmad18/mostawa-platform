import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Link } from '../../components/nav';
import { useStore } from '../store';
import { Loading } from '../../components/loading';
import { Icon, Logo, PasswordInput } from '../ui';

type LoginRole = 'student' | 'teacher' | 'admin' | 'staff';

function homeFor(role?: string) {
    return role === 'teacher' ? '/teacher' : role === 'admin' ? '/admin' : role === 'staff' ? '/performance' : '/student';
}

export function Login() {
    const { state, login, ready } = useStore();
    const router = useRouter();
    const [role, setRole] = useState<LoginRole>('student');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    if (!ready) return <Loading />;
    if (state.sessionUserId) {
        const user = state.users.find((item) => item.id === state.sessionUserId);
        return <div className="ms-page ms-page--narrow">
            <div className="ms-card ms-card--center">
                <h2 className="ms-h2">أنت مسجّل الدخول بالفعل</h2>
                <p className="ms-muted">الحساب: {user?.name}</p>
                <Link to={homeFor(user?.role)} className="ms-btn ms-btn--primary">الدخول إلى اللوحة</Link>
            </div>
        </div>;
    }

    const submit = async () => {
        setError(null);
        setPending(false);
        const result = await login(email, password, role);
        if (!result.ok) {
            setError(result.error || 'تعذّر تسجيل الدخول');
            setPending(result.status === 'pending');
            return;
        }
        // Straight into the dashboard: making someone press a second button after signing in
        // reads as a stuck screen.
        router.replace(role === 'teacher' ? '/teacher' : role === 'admin' ? '/admin' : role === 'staff' ? '/performance' : '/student');
    };

    return <div className="ms-page ms-page--auth">
        <div className="ms-auth">
            <div className="ms-auth__card" onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}>
                <div className="ms-auth__card-head">
                    <Logo size={34} />
                    <div>
                        <h1 className="ms-h2">تسجيل الدخول</h1>
                        <p className="ms-muted ms-small">أهلاً بيك، سجّل دخولك كمتابعة</p>
                    </div>
                </div>

                <div className="ms-tabs" role="tablist">
                    <button type="button" role="tab" aria-selected={role === 'student'} className={role === 'student' ? 'is-active' : ''} onClick={() => setRole('student')}>طالب</button>
                    <button type="button" role="tab" aria-selected={role === 'teacher'} className={role === 'teacher' ? 'is-active' : ''} onClick={() => setRole('teacher')}>معلم</button>
                    <button type="button" role="tab" aria-selected={role === 'admin'} className={role === 'admin' ? 'is-active' : ''} onClick={() => setRole('admin')}>مسؤول النظام</button>
                    <button type="button" role="tab" aria-selected={role === 'staff'} className={role === 'staff' ? 'is-active' : ''} onClick={() => setRole('staff')}>الإدارة</button>
                </div>

                <label className="ms-field">
                    <span>البريد الإلكتروني</span>
                    <div className="ms-field__box">
                        <Icon name="mail" size={16} />
                        <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@std.asu.edu.eg" autoComplete="email" dir="ltr" />
                    </div>
                </label>

                <label className="ms-field">
                    <span>كلمة المرور</span>
                    <div className="ms-field__box">
                        <Icon name="key" size={16} />
                        <PasswordInput label="كلمة المرور" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" autoComplete="current-password" />
                    </div>
                </label>

                <div className="ms-row-between">
                    <label className="ms-check"><input type="checkbox" defaultChecked /> تذكرني ٣٠ يوماً</label>
                    <span className="ms-muted ms-small">نسيت كلمة المرور؟ كلّم مسؤول النظام</span>
                </div>

                {error ? <div className={`ms-alert ms-alert--${pending ? 'amber' : 'red'}`}>
                    <Icon name={pending ? 'clock' : 'alert'} size={16} />
                    <span>{error}{pending ? ' — كلّم مسؤول النظام لمراجعة طلبك.' : ''}</span>
                </div> : null}

                <button type="button" className="ms-btn ms-btn--primary ms-btn--block" onClick={submit}>دخول</button>

                <div className="ms-note">
                    <Icon name="alert" size={15} />
                    <span>الحسابات بتتعمل عن طريق مسؤول النظام. لو معندكش حساب، كلّم مسؤول النظام يعملك واحد.</span>
                </div>
                <div className="ms-auth__foot">حساب الطالب والمعلم ومسؤول النظام بيعملهم مسؤول النظام نفسه.</div>
                {role === 'staff' ? <div className="ms-note">
                    <Icon name="alert" size={15} />
                    <span>دخول الإدارة للمتابعة بس: بيشوف مستوى السنين والمقررات والطلاب، ومش بيعمل حسابات ولا بيعدّل درجات. الحساب بيعمله مسؤول النظام.</span>
                </div> : null}
            </div>
            <div className="ms-auth__side">
                <div className="ms-eyebrow">مفتاح الدخول</div>
                <h2 className="ms-h2">حساب الطالب والمعلم ومسؤول النظام والإدارة</h2>
                <p className="ms-muted">كل دور بيدخل على واجهة مختلفة، والمحتوى اللي يشوفه بيتحدد من دوره في قاعدة البيانات.</p>
                <ul className="ms-list">
                    <li><Icon name="user" size={16} /> الطالب: يدرس الدروس، يدخل الاختبارات بالترتيب، ويشوف تقرير نقاط ضعفه.</li>
                    <li><Icon name="shield" size={16} /> المعلم: يجهّز الاختبارات، ويتابع أداء المجموعة والتقارير.</li>
                    <li><Icon name="lock" size={16} /> مسؤول النظام: بيعمل حسابات المعلمين والطلاب والإدارة، وهو الوحيد اللي يضيف أو يشيل حساب. مالوش دعوة بالاختبارات ولا الدرجات.</li>
                    <li><Icon name="trend" size={16} /> الإدارة: بتتابع مستوى السنين والمقررات والطلاب، ومش بتعمل حسابات ولا بتعدّل درجات.</li>
                </ul>
            </div>

        </div>
    </div>;
}
