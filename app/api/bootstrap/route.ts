import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { loadModel, publicSnapshot, studentSnapshot, teacherSnapshot } from '@/lib/model';
import { fail } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const user = await currentUser();
        const model = await loadModel();
        const state = !user
            ? publicSnapshot(model)
            : user.role === 'teacher'
                ? teacherSnapshot(model, user.id)
                : studentSnapshot(model, user.id);
        return NextResponse.json({ state }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
