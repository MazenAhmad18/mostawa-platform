import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { updateAccount } from '@/lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The admin corrects an existing account: name, email, university number, group, and the year
// a student belongs to (the dashboard never infers it).
export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        const result = await updateAccount(user, {
            accountId: String(body.accountId || ''),
            name: body.name === undefined ? undefined : String(body.name),
            email: body.email === undefined ? undefined : String(body.email),
            studentNo: body.studentNo === undefined ? undefined : String(body.studentNo),
            group: body.group === undefined ? undefined : String(body.group),
            title: body.title === undefined ? undefined : String(body.title),
            department: body.department === undefined ? undefined : String(body.department),
            academicYear: body.academicYear === undefined
                ? undefined
                : body.academicYear === null || body.academicYear === '' ? null : Number(body.academicYear),
        });
        return NextResponse.json({ ok: true, account: result }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
