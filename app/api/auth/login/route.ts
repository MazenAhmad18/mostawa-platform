import { NextResponse } from 'next/server';
import { createSession } from '@/lib/auth';
import { fail, readBody } from '@/lib/http';
import { loginAccount } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const body = await readBody<any>(request);
        const requested = String(body.role || 'student');
        const role = requested === 'teacher' ? 'teacher'
            : requested === 'admin' ? 'admin'
            : requested === 'staff' ? 'staff'
            : 'student';
        const account = await loginAccount(String(body.email || ''), String(body.password || ''), role);
        await createSession(account.id, request.headers.get('user-agent'));
        return NextResponse.json({ ok: true, user: account });
    } catch (error) {
        return fail(error);
    }
}
