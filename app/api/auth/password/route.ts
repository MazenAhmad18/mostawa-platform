import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { currentUser, SESSION_COOKIE } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { changePassword } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const token = (await cookies()).get(SESSION_COOKIE)?.value || '';
        const keep = token ? crypto.createHash('sha256').update(token).digest('hex') : undefined;
        await changePassword(user.id, String(body.current || ''), String(body.next || ''), keep);
        return NextResponse.json({ ok: true });
    } catch (error) {
        return fail(error);
    }
}
