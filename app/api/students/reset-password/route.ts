import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { resetStudentPassword } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const result = await resetStudentPassword(user, String(body.studentId || ''));
        // The temporary password travels back once, in this response only.
        return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
