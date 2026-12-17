import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { loadModel, adminSnapshot, publicSnapshot, staffSnapshot, studentSnapshot, teacherSnapshot } from '@/lib/model';
import { fail } from '@/lib/http';
import { markAnnouncementsRead } from '@/lib/announcements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const user = await currentUser();
        const model = await loadModel();
        const state = !user
            ? publicSnapshot(model)
            : user.role === 'admin'
                ? adminSnapshot(model, user.id)
                : user.role === 'staff'
                    ? staffSnapshot(model, user.id)
                : user.role === 'teacher'
                    ? teacherSnapshot(model, user.id)
                    : studentSnapshot(model, user.id);
        // Opening the app counts as seeing the class feed: the marker for these posts
        // is gone next time, even if the page is left before the browser sends a receipt.
        if (user && user.role === 'student') {
            try { await markAnnouncementsRead(user); } catch { /* the feed still renders */ }
        }
        return NextResponse.json({ state }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
