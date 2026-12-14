import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { setAccountActive } from '@/lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The admin switches a teacher or student account off, or back on.
export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const result = await setAccountActive(user, String(body.accountId || ''), Boolean(body.active));
        return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
