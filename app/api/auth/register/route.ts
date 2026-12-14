import { NextResponse } from 'next/server';
import { fail, readBody } from '@/lib/http';
import { registerAccount } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const body = await readBody<any>(request);
        const result = await registerAccount({
            name: String(body.name || ''), email: String(body.email || ''),
            password: String(body.password || ''), studentNo: String(body.studentNo || ''),
            phone: String(body.phone || ''), teacherId: String(body.teacherId || ''),
        });
        return NextResponse.json({ ok: true, id: result.id, teacherName: result.teacherName });
    } catch (error) {
        return fail(error);
    }
}
