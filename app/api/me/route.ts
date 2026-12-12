import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { updateProfile } from '@/lib/rules';

export const runtime = 'nodejs';

export async function PATCH(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<Record<string, unknown>>(request);
        await updateProfile(user.id, body || {});
        return NextResponse.json({ ok: true });
    } catch (error) {
        return fail(error);
    }
}
