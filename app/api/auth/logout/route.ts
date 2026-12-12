import { NextResponse } from 'next/server';
import { destroySession } from '@/lib/auth';
import { fail } from '@/lib/http';

export const runtime = 'nodejs';

export async function POST() {
    try {
        await destroySession();
        return NextResponse.json({ ok: true });
    } catch (error) {
        return fail(error);
    }
}
