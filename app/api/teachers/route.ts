import { NextResponse } from 'next/server';
import { fail } from '@/lib/http';
import { joinableTeachers } from '@/lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Public: the teachers a student can ask to join. Only a name and a title leave the server, no
// email and no account details.
export async function GET() {
    try {
        const teachers = await joinableTeachers();
        return NextResponse.json({
            teachers: teachers.map((teacher) => ({
                id: teacher.id, name: teacher.name, title: teacher.title, department: teacher.department,
            })),
        }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        return fail(error);
    }
}
