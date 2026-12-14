import { NextResponse } from 'next/server';
import { createSession } from '@/lib/auth';
import { fail, readBody } from '@/lib/http';
import { adminExists, setupFirstAdmin } from '@/lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// First run only: tells the setup page whether the one admin account still has to be created.
export async function GET() {
    try {
        const needsSetup = !(await adminExists());
        return NextResponse.json({ needsSetup }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}

export async function POST(request: Request) {
    try {
        const body = await readBody<any>(request);
        const account = await setupFirstAdmin({
            name: String(body.name || ''),
            email: String(body.email || ''),
            password: String(body.password || ''),
        });
        // Signed in straight away: the person who just created the admin account is the admin.
        await createSession(account.id, request.headers.get('user-agent'));
        return NextResponse.json({ ok: true, user: account });
    } catch (error) {
        return fail(error);
    }
}
