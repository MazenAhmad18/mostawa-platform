import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { moveStudent } from '@/lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The admin moves a student from one teacher's class to another.
export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const result = await moveStudent(user, String(body.studentId || ''), String(body.teacherId || ''));
        return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
