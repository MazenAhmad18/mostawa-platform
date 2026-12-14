import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

/**
 * Self-registration is closed. Accounts are created by the system admin from the admin panel, so
 * this endpoint no longer accepts anything — an old cached page that still posts here is refused
 * with the same explanation the /register screen gives.
 */
export async function POST() {
    return NextResponse.json(
        { ok: false, error: 'الحسابات بتتعمل عن طريق مسؤول النظام. كلّم مسؤول النظام لو محتاج حساب.' },
        { status: 403 },
    );
}
