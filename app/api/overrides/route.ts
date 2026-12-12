import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { setAttemptOverride } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const maxAttempts = body.maxAttempts === null || body.maxAttempts === undefined ? null : Number(body.maxAttempts);
        await setAttemptOverride(user, String(body.studentId || ''), String(body.quizId || ''), maxAttempts);
        return NextResponse.json({ ok: true });
    } catch (error) {
        return fail(error);
    }
}
