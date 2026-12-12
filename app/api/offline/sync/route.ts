import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { syncOfflineAttempt } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const result = await syncOfflineAttempt(
            user,
            String(body.token || ''),
            Array.isArray(body.answers) ? body.answers : [],
            Number(body.clientDurationSec || 0)
        );
        return NextResponse.json({ ok: true, ...result });
    } catch (error) {
        return fail(error);
    }
}
