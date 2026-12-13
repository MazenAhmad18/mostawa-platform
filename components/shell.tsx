'use client';
import React from 'react';
import { useStore } from '@/src/store';
import { TopBar } from '@/src/ui';
import { ForcePasswordChange } from './force-password';
import { OfflineSync } from './offline-sync';

export function Shell({ children }: { children: React.ReactNode }) {
    const { state, ready, setTheme, logout, dataAsOf } = useStore();
    const user = state.users.find((item) => item.id === state.sessionUserId);
    if (user?.mustChangePassword) return <ForcePasswordChange />;
    return <div className="ms-app" data-theme={state.theme} dir="rtl" lang="ar">
        <TopBar
            theme={state.theme}
            onTheme={() => setTheme(state.theme === 'dark' ? 'light' : 'dark')}
            user={user}
            onLogout={() => { void logout(); }}
            pending={!ready}
        />
        <main className="ms-main">{children}</main>
        <footer className="ms-appfoot">
            <span>مستوى · منصة الاختبارات التفاعلية المتتابعة</span>
            <OfflineSync />
            {dataAsOf ? <span className="ms-stale">نسخة محفوظة · آخر تحديث {new Date(dataAsOf).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })}</span> : null}
            <span>{!ready ? '' : user ? 'تقدمك محفوظ على السيرفر' : 'سجّل دخولك لتحفظ تقدمك'}</span>
        </footer>
    </div>;
}
