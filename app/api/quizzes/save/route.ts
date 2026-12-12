import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { fail, HttpError, readBody } from '@/lib/http';
import { saveQuiz } from '@/lib/rules';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        const body = await readBody<any>(request);
        if (!body?.quiz?.id) throw new HttpError(400, 'بيانات الاختبار ناقصة');
        await saveQuiz(user, body.quiz, Array.isArray(body.questions) ? body.questions : []);
        return NextResponse.json({ ok: true, quizId: body.quiz.id });
    } catch (error) {
        return fail(error);
    }
}
