import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { createAccount, type AccountInput } from '@/lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The admin creates a teacher account or a student account. Nobody else can.
export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const input: AccountInput = {
            role: body.role === 'teacher' ? 'teacher' : body.role === 'staff' ? 'staff' : 'student',
            name: String(body.name || ''),
            email: String(body.email || ''),
            password: String(body.password || ''),
            studentNo: String(body.studentNo || ''),
            // An admin or a teacher has no academic year, and the form sends `null` for it.
            // Only a real value becomes a number; a missing one stays empty instead of turning into 0.
            academicYear: body.academicYear === undefined || body.academicYear === null || body.academicYear === ''
                ? null
                : Number(body.academicYear),
            group: String(body.group || ''),
            phone: String(body.phone || ''),
            title: String(body.title || ''),
            department: String(body.department || ''),
            teacherId: String(body.teacherId || ''),
        };
        const account = await createAccount(user, input);
        return NextResponse.json({ ok: true, account }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
