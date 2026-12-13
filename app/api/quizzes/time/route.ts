import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { setQuizTiming } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const result = await setQuizTiming(user, String(body.quizId || ''), {
            timeLimitMin: Number(body.timeLimitMin),
            opensAt: body.opensAt ? String(body.opensAt) : null,
            closesAt: body.closesAt ? String(body.closesAt) : null,
        });
        return NextResponse.json({ ok: true, ...result });
    } catch (error) {
        return fail(error);
    }
}
