import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { updateStudentNumber } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const result = await updateStudentNumber(user, String(body.studentId || ''), String(body.studentNo ?? ''));
        return NextResponse.json({ ok: true, ...result });
    } catch (error) {
        return fail(error);
    }
}
