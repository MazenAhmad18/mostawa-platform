
// Public nav links land on the landing page sections that describe them.
export function jumpTo(id: string) {
    let tries = 0;
    const run = () => {
        const target = document.getElementById(id);
        if (!target) {
            if (tries++ < 15) window.setTimeout(run, 80);
            return;
        }
        try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { target.scrollIntoView(); }
        target.classList.remove('ms-jump-flash');
        void target.offsetWidth;
        target.classList.add('ms-jump-flash');
        window.setTimeout(() => target.classList.remove('ms-jump-flash'), 1500);
    };
    run();
}
import React from 'react';
import { Link, NavLink } from '../components/nav';
import { initials, toAr } from './logic';
import { AvatarCrop } from './crop';
import type { User } from './types';

type IconName =
    | 'trend' | 'lock' | 'check' | 'play' | 'clock' | 'users' | 'file' | 'alert'
    | 'award' | 'sun' | 'moon' | 'logout' | 'mail' | 'key' | 'user' | 'left' | 'right'
    | 'shield' | 'target' | 'book' | 'bars' | 'calendar' | 'close' | 'refresh' | 'eye' | 'eyeOff' | 'list'
    | 'plus' | 'trash' | 'edit' | 'up' | 'down';

const paths: Record<IconName, React.ReactNode> = {
    plus: <><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></>,
    trash: <><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
    up: <><polyline points="6 15 12 9 18 15" /></>,
    down: <><polyline points="6 9 12 15 18 9" /></>,
    trend: <><polyline points="3 17 9 11 13 15 21 7" /><polyline points="15 7 21 7 21 13" /></>,
    lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
    check: <polyline points="4 12 9 17 20 6" />,
    play: <polygon points="7 4 20 12 7 20" />,
    clock: <><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 16 14" /></>,
    users: <><path d="M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1" /><circle cx="9" cy="7" r="3.5" /><path d="M22 20v-1a4 4 0 0 0-3-3.8" /><path d="M16 3.6a3.5 3.5 0 0 1 0 6.8" /></>,
    file: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><polyline points="14 3 14 8 19 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></>,
    alert: <><path d="M12 3l9 16H3z" /><line x1="12" y1="9" x2="12" y2="14" /><circle cx="12" cy="17" r="0.6" fill="currentColor" /></>,
    award: <><circle cx="12" cy="9" r="6" /><polyline points="8.5 14 7 22 12 19 17 22 15.5 14" /></>,
    sun: <><circle cx="12" cy="12" r="4.2" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" /></>,
    moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
    logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><polyline points="10 8 6 12 10 16" /><line x1="6" y1="12" x2="16" y2="12" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><polyline points="3 7 12 13 21 7" /></>,
    key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9 2 2-2 2 2 2-3 3-2-2-2 2" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" /></>,
    left: <><line x1="19" y1="12" x2="5" y2="12" /><polyline points="11 6 5 12 11 18" /></>,
    right: <><line x1="5" y1="12" x2="19" y2="12" /><polyline points="13 6 19 12 13 18" /></>,
    shield: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><polyline points="9 12 11.5 14.5 15.5 10" /></>,
    target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" fill="currentColor" /></>,
    book: <><path d="M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 1-2-2z" /><path d="M20 5a2 2 0 0 0-2-2h-6v18h6a2 2 0 0 0 2-2z" /></>,
    bars: <><line x1="6" y1="20" x2="6" y2="13" /><line x1="12" y1="20" x2="12" y2="8" /><line x1="18" y1="20" x2="18" y2="4" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><line x1="8" y1="3" x2="8" y2="7" /><line x1="16" y1="3" x2="16" y2="7" /><line x1="3" y1="11" x2="21" y2="11" /></>,
    close: <><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></>,
    refresh: <><polyline points="20 5 20 10 15 10" /><path d="M19 10a7.5 7.5 0 1 0-1.5 7" /></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" /><circle cx="12" cy="12" r="2.6" /></>,
    eyeOff: <><path d="M4 4l16 16" /><path d="M9.9 5.2A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.4 4.2" /><path d="M6.6 7.2A17.9 17.9 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.2-.9" /><path d="M10.4 10.5a2.6 2.6 0 0 0 3.2 3.2" /></>,
    list: <><line x1="8" y1="6" x2="20" y2="6" /><line x1="8" y1="12" x2="20" y2="12" /><line x1="8" y1="18" x2="20" y2="18" /><circle cx="4" cy="6" r="1" fill="currentColor" /><circle cx="4" cy="12" r="1" fill="currentColor" /><circle cx="4" cy="18" r="1" fill="currentColor" /></>,
};

export function PasswordInput({ value, onChange, placeholder, autoComplete, invalid, ltr = true, label }: {
    value: string;
    label: string;
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
    placeholder?: string;
    autoComplete?: string;
    invalid?: boolean;
    ltr?: boolean;
}) {
    const [shown, setShown] = React.useState(false);
    return <span className="ms-pw">
        <input
            type={shown ? 'text' : 'password'}
            className={invalid ? 'is-error' : ''}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            autoComplete={autoComplete}
            aria-label={label}
            dir={ltr ? 'ltr' : undefined}
        />
        <button
            type="button"
            className="ms-pw__toggle"
            aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            aria-pressed={shown}
            title={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            onClick={() => setShown((current) => !current)}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.stopPropagation(); } }}
        >
            <Icon name={shown ? 'eyeOff' : 'eye'} size={16} />
        </button>
    </span>;
}

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
    return <svg className="ms-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function Logo({ size = 40 }: { size?: number }) {
    return <span className="ms-logo" style={{ width: size, height: size }} aria-hidden="true">
        <svg viewBox="0 0 48 48" width={size} height={size}>
            <defs>
                <linearGradient id="msLogoGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#8FE3D6" />
                    <stop offset="55%" stopColor="#43C0AF" />
                    <stop offset="100%" stopColor="#2E9C8D" />
                </linearGradient>
            </defs>
            <rect x="0" y="0" width="48" height="48" rx="14" fill="url(#msLogoGrad)" />
            <rect x="11" y="26" width="6" height="10" rx="3" fill="#0B1728" opacity="0.85" />
            <rect x="21" y="20" width="6" height="16" rx="3" fill="#0B1728" opacity="0.85" />
            <rect x="31" y="14" width="6" height="22" rx="3" fill="#0B1728" opacity="0.85" />
            <path d="M10 22 L20 15 L28 18 L38 9" fill="none" stroke="#0B1728" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M33 9 h6 v6" fill="none" stroke="#0B1728" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    </span>;
}

export function Pill({ children, tone = 'mint', icon }: { children: React.ReactNode; tone?: 'mint' | 'amber' | 'red' | 'neutral' | 'good'; icon?: IconName }) {
    return <span className={`ms-pill ms-pill--${tone}`}>{icon ? <Icon name={icon} size={14} /> : null}{children}</span>;
}

export function Bar({ value, tone = 'mint' }: { value: number; tone?: 'mint' | 'amber' | 'red' | 'good' }) {
    return <span className="ms-bar" role="presentation"><span className={`ms-bar__fill ms-bar__fill--${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></span>;
}

export function Metric({ icon, label, value, sub, children }: { icon: IconName; label: string; value: React.ReactNode; sub?: string; children?: React.ReactNode }) {
    return <div className="ms-metric">
        <div className="ms-metric__head"><Icon name={icon} size={16} /><span>{label}</span></div>
        <div className="ms-metric__value">{value}</div>
        {children}
        {sub ? <div className="ms-metric__sub">{sub}</div> : null}
    </div>;
}

export function Donut({ value, tone = 'red', label }: { value: number; tone?: 'mint' | 'red'; label?: string }) {
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    const dash = (Math.max(0, Math.min(100, value)) / 100) * circumference;
    return <div className={`ms-donut ms-donut--${tone}`}>
        <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
            <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="10" />
            <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference}`} transform="rotate(-90 60 60)" />
        </svg>
        <div className="ms-donut__label">
            <strong>{toAr(Math.round(value))}٪</strong>
            <small>{label || 'الدرجة'}</small>
        </div>
    </div>;
}

export function Avatar({ name, photo, size = 40 }: { name: string; photo?: string; size?: number }) {
    if (photo) {
        return <span className="ms-avatar ms-avatar--photo" style={{ width: size, height: size }}>
            <img src={photo} alt={name} />
        </span>;
    }
    return <span className="ms-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>{initials(name)}</span>;
}

export function PhotoPicker({ name, photo, onChange }: { name: string; photo?: string; onChange: (photo: string | null) => void }) {
    const [error, setError] = React.useState<string | null>(null);
    const [busy, setBusy] = React.useState(false);
    const [pending, setPending] = React.useState<File | null>(null);
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    // The picked file opens the crop editor; nothing is saved until «استخدام الصورة».
    const pick = (file: File | undefined) => {
        if (!file) return;
        setError(null);
        setPending(file);
        if (inputRef.current) inputRef.current.value = '';
    };

    const pickAnother = () => {
        setPending(null);
        inputRef.current?.click();
    };

    const confirmCrop = (dataUrl: string) => {
        setPending(null);
        setBusy(true);
        try {
            onChange(dataUrl);
        } finally {
            setBusy(false);
        }
    };

    return <div className="ms-photo">
        <Avatar name={name} photo={photo} size={84} />
        <div className="ms-photo__body">
            <div className="ms-photo__title">صورتك الشخصية</div>
            <div className="ms-muted ms-small">JPG أو PNG أو WebP، أقل من ٥ ميجابايت. بنصغّرها تلقائياً قبل الحفظ.</div>
            <div className="ms-photo__actions">
                <button type="button" className="ms-btn ms-btn--soft ms-btn--xs" onClick={() => inputRef.current?.click()} disabled={busy}>
                    <Icon name="plus" size={14} /> {photo ? 'تغيير الصورة' : 'رفع صورة'}
                </button>
                {photo ? <button type="button" className="ms-btn ms-btn--ghost ms-btn--xs" onClick={() => { onChange(null); setError(null); }}>
                    <Icon name="trash" size={14} /> إزالة
                </button> : null}
            </div>
            {error ? <div className="ms-error ms-photo__error">{error}</div> : null}
        </div>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="ms-photo__input"
            onChange={(event) => pick(event.target.files?.[0])} />
        {pending ? <AvatarCrop
            file={pending}
            onCancel={() => setPending(null)}
            onPickAnother={pickAnother}
            onConfirm={confirmCrop}
        /> : null}
    </div>;
}

// From another page the section only exists after the landing page mounts, so remember
// which one was asked for and let the landing page scroll once its data is there.
export function jumpFromOtherPage(id: string) {
    try { window.sessionStorage.setItem('mostawa.jump', id); } catch { /* ignore */ }
    window.location.assign('/');
}

export function TopBar({ theme, onTheme, user, onLogout, pending }: {
    theme: 'dark' | 'light';
    onTheme: () => void;
    user?: User;
    onLogout: () => void;
    /** The session has not been read yet: show the bar without any account links. */
    pending?: boolean;
}) {
    const isTeacher = user?.role === 'teacher';
    const isAdmin = user?.role === 'admin';
    const isStaff = user?.role === 'staff';
    const homeHref = user ? (isAdmin ? '/admin' : isStaff ? '/performance' : isTeacher ? '/teacher' : '/student') : '/';
    if (pending) {
        return <header className="ms-topbar">
            <div className="ms-topbar__inner">
                <Link to="/" className="ms-brand" aria-label="الصفحة الرئيسية">
                    <span className="ms-brand__mark"><Logo size={38} /></span>
                    <span className="ms-brand__text"><strong>مستوى</strong><small>منصة الاختبارات الذكية</small></span>
                </Link>
                <nav className="ms-nav" aria-label="التنقل الرئيسي" />
                <div className="ms-actions">
                    <button type="button" className="ms-theme" onClick={onTheme} aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}>
                        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
                    </button>
                </div>
            </div>
        </header>;
    }
    return <header className="ms-topbar">
        <div className="ms-topbar__inner">
            <Link
                to={homeHref}
                className="ms-brand"
                aria-label={isAdmin ? 'الرئيسية — لوحة مسؤول النظام' : isStaff ? 'الرئيسية — متابعة الأداء' : isTeacher ? 'الرئيسية — لوحة المعلم' : user ? 'الرئيسية — لوحة تقدمي' : 'الصفحة الرئيسية'}
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
                <span className="ms-brand__mark"><Logo size={38} /></span>
                <span className="ms-brand__text"><strong>مستوى</strong><small>منصة الاختبارات الذكية</small></span>
            </Link>

            <nav className="ms-nav" aria-label="التنقل الرئيسي">
                {user ? <>
                    {isStaff ? <>
                        <NavLink to="/performance" end>متابعة الأداء</NavLink>
                        <NavLink to="/profile" end>بياناتي</NavLink>
                    </> : isAdmin ? <>
                        <NavLink to="/admin" end>الحسابات</NavLink>
                        <NavLink to="/performance" end>متابعة الأداء</NavLink>
                        <NavLink to="/profile" end>بياناتي</NavLink>
                    </> : <>
                        <NavLink to={isTeacher ? '/teacher' : '/student'} end>{isTeacher ? 'الرئيسية' : 'لوحة تقدمي'}</NavLink>
                        <NavLink to={isTeacher ? '/teacher/students' : '/student/quizzes'} end={!isTeacher}>{isTeacher ? 'طلابي' : 'الاختبارات'}</NavLink>
                        {isTeacher ? null : <NavLink to="/student/attempts" end>محاولاتي</NavLink>}
                        {isTeacher ? <NavLink to="/teacher/quizzes">الاختبارات</NavLink> : null}
                        <NavLink to={isTeacher ? '/teacher/report' : '/student/report'} end>{isTeacher ? 'التقارير' : 'تقرير التقدم'}</NavLink>
                        <NavLink to="/profile" end>بياناتي</NavLink>
                    </>}
                </> : <>
                    <NavLink to="/" end>الرئيسية</NavLink>
                    <Link to="/#ms-quizzes" onClick={(event: React.MouseEvent) => {
                        event.preventDefault();
                        if (window.location.pathname === '/') jumpTo('ms-quizzes'); else jumpFromOtherPage('ms-quizzes');
                    }}>الاختبارات</Link>
                    <Link to="/#ms-course" onClick={(event: React.MouseEvent) => {
                        event.preventDefault();
                        if (window.location.pathname === '/') jumpTo('ms-course'); else jumpFromOtherPage('ms-course');
                    }}>المقررات</Link>
                    <Link to="/login">لوحة تقدمي</Link>
                </>}
            </nav>

            <div className="ms-actions">
                <button type="button" className="ms-theme" onClick={onTheme} aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}>
                    <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
                </button>
                {user ? <>
                    <Link to="/profile" className="ms-user" aria-label="بياناتي">
                        <Avatar name={user.name} photo={user.photo} size={30} /><span>{user.name}</span>
                    </Link>
                    <button type="button" className="ms-btn ms-btn--ghost ms-btn--sm ms-logout" onClick={onLogout} aria-label="خروج">
                        <Icon name="logout" size={15} /> <span className="ms-logout__label">خروج</span>
                    </button>
                </> : <>
                    <Link to="/login" className="ms-btn ms-btn--primary ms-btn--sm">تسجيل الدخول</Link>
                </>}
            </div>
        </div>
    </header>;
}

export function SectionHead({ eyebrow, title, aside }: { eyebrow?: string; title: string; aside?: React.ReactNode }) {
    return <div className="ms-section-head">
        <div>
            {eyebrow ? <div className="ms-eyebrow">{eyebrow}</div> : null}
            <h1 className="ms-h1">{title}</h1>
        </div>
        {aside ? <div className="ms-section-head__aside">{aside}</div> : null}
    </div>;
}
