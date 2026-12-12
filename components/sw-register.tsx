'use client';

import { useEffect } from 'react';

export function ServiceWorker() {
    useEffect(() => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
        const timer = window.setTimeout(() => {
            navigator.serviceWorker.register('/sw.js').catch(() => {});
        }, 1200);
        return () => window.clearTimeout(timer);
    }, []);
    return null;
}
