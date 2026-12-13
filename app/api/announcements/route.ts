import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { editAnnouncement, markAnnouncementsRead, postAnnouncement, removeAnnouncement } from '@/lib/announcements';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const action = String(body.action || '');
        if (action === 'create') {
            const created = await postAnnouncement(user, body.body, body.courseId);
            return NextResponse.json({ ok: true, id: created.id });
        }
        if (action === 'update') {
            await editAnnouncement(user, String(body.id || ''), body.body);
            return NextResponse.json({ ok: true });
        }
        if (action === 'delete') {
            await removeAnnouncement(user, String(body.id || ''));
            return NextResponse.json({ ok: true });
        }
        if (action === 'read') {
            await markAnnouncementsRead(user);
            return NextResponse.json({ ok: true });
        }
        throw new HttpError(400, 'طلب غير معروف');
    } catch (error) {
        return fail(error);
    }
}
