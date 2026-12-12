'use client';

import React from 'react';
import { listQueue, syncQueue } from '@/src/offline';
import { toAr } from '@/src/logic';

/** Sends results the phone held while it had no connection, and says so while any are waiting. */
export function OfflineSync() {
    const [pending, setPending] = React.useState(0);
    const [justSynced, setJustSynced] = React.useState(0);

    React.useEffect(() => {
        let alive = true;
        const refresh = async () => {
            try {
                const items = await listQueue();
                if (alive) setPending(items.length);
            } catch { /* private mode without IndexedDB */ }
        };
        const flush = async () => {
            try {
                const result = await syncQueue();
                if (!alive) return;
                if (result.synced) setJustSynced(result.synced);
                setPending(result.pending);
            } catch { /* ignore */ }
        };
        void refresh();
        void flush();
        const onOnline = () => { void flush(); };
        window.addEventListener('online', onOnline);
        const timer = window.setInterval(() => { void flush(); }, 20000);
        return () => {
            alive = false;
            window.removeEventListener('online', onOnline);
            window.clearInterval(timer);
        };
    }, []);

    if (!pending && !justSynced) return null;
    return <span className="ms-sync">
        {pending ? `${toAr(pending)} نتيجة محفوظة على التليفون، هتتبعت أول ما النت يرجع` : `اتبعتت ${toAr(justSynced)} نتيجة للسيرفر`}
    </span>;
}
