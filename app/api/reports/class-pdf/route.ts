import { currentUser } from '@/lib/auth';
import { fail, HttpError } from '@/lib/http';
import { loadModel, teacherSnapshot } from '@/lib/model';
import { buildClassReportPdf } from '@/lib/pdf';
import {
    approvedStudents, averageScore, bestScore, orderedQuizzes, passedCount, studentVerdict, syncCatalog, toAr,
} from '@/src/logic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const arDigits = (value: number | string) => String(value).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export async function GET() {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        if (user.role !== 'teacher') throw new HttpError(403, 'التصدير للمعلم فقط');

        // The export must be the same class the teacher sees on screen: his own course only. The
        // full model carries every course, so it is narrowed to the teacher's snapshot first.
        const model = teacherSnapshot(await loadModel(), user.id);
        syncCatalog(model.quizzes, model.questions);
        const students = approvedStudents(model).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        const quizzes = orderedQuizzes();

        const rows = students.map((student, index) => {
            const attempts = model.attempts.filter((attempt) => attempt.studentId === student.id && attempt.status === 'submitted').length;
            const average = averageScore(model, student.id);
            const passed = passedCount(model, student.id);
            const progress = quizzes.length ? Math.round((passed / quizzes.length) * 100) : 0;
            const row = [
                arDigits(index + 1),
                student.name,
                student.email,
                student.studentNo || '-',
                arDigits(attempts),
                average === null ? '-' : arDigits(Math.round(average)),
                arDigits(passed),
                arDigits(progress),
                studentVerdict(average).label,
            ];
            quizzes.forEach((quiz) => {
                const score = bestScore(model, student.id, quiz.id);
                row.push(score === null ? '-' : arDigits(Math.round(score)));
            });
            return row;
        });

        const course = ((model as any).courses || []).find((item: any) => item.teacherId === user.id);
        const today = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
        // The class average is the average of the students who actually have a score, the same
        // figure the report screen shows. Counting a student who has not started as zero dragged
        // the number down to ١٧ بالمئة in a class where the only graded student scored ١٠٠.
        const scored = students.map((student) => averageScore(model, student.id)).filter((value): value is number => value !== null);
        const averageOfClass = scored.length ? Math.round(scored.reduce((sum, value) => sum + value, 0) / scored.length) : null;
        // The auto-created course is already named «مقرر …», so the prefix is added only once.
        const courseName = course?.name || 'المقرر';
        const courseLabel = courseName.startsWith('مقرر') ? courseName : `مقرر ${courseName}`;
        const fullMarkers = students.filter((student) => quizzes.length && passedCount(model, student.id) === quizzes.length).length;

        const buffer = await buildClassReportPdf({
            title: 'تقرير أداء الفصل - منصة مستوى',
            subtitle: `${courseLabel} - ${arDigits(students.length)} طالباً - ${arDigits(quizzes.length)} اختبارات`,
            className: `الفصل الدراسي ${course?.term || ''}`.trim(),
            dateLine: today,
            summary: `الأعمدة الأخيرة: درجة كل وحدة | متوسط الفصل ${averageOfClass === null ? '—' : `${arDigits(averageOfClass)} بالمئة`} - ${arDigits(fullMarkers)} طالباً أتمّوا كل الاختبارات`,
            columns: [
                { key: 'n', label: '#', width: 22 },
                { key: 'name', label: 'الطالب', width: 140 },
                { key: 'email', label: 'البريد الجامعي', width: 202 },
                { key: 'no', label: 'الرقم', width: 84 },
                { key: 'attempts', label: 'محاولات', width: 58 },
                { key: 'avg', label: 'المتوسط', width: 60 },
                { key: 'passed', label: 'مجتاز', width: 46 },
                { key: 'progress', label: 'التقدم', width: 50 },
                { key: 'verdict', label: 'الحالة', width: 88 },
                // The quiz columns are labelled in full. A bare «و١» printed as a lone letter and a
                // digit, which reads as stray characters in the exported report, so the columns are
                // wide enough for the whole label.
                ...quizzes.map((quiz, index) => ({ key: quiz.id, label: `اختبار ${toAr(index + 1)}`, width: 54 })),
            ],
            rows,
        });

        return new Response(new Uint8Array(buffer), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': 'attachment; filename="mostawa-class-results.pdf"',
                'Cache-Control': 'no-store',
            },
        });
    } catch (error) {
        // A signed-out or non-teacher request is a 401/403, not a broken export: hand the error to
        // the shared handler so the status and the Arabic message reach the caller.
        if (error instanceof HttpError) return fail(error);
        console.error('[class-pdf]', error);
        const message = error instanceof Error ? error.message : String(error);
        return new Response(JSON.stringify({ error: 'PDF export failed', detail: message }), {
            status: 500, headers: { 'content-type': 'application/json' },
        });
    }
}
