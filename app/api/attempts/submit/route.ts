import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError } from '@/lib/http';
import { submitCurrentAttempt } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST() {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const result = await submitCurrentAttempt(user);
        return NextResponse.json({ ok: true, ...result });
    } catch (error) {
        return fail(error);
    }
}
