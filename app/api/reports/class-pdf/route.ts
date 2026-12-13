import { currentUser } from '@/lib/auth';
import { fail, HttpError } from '@/lib/http';
import { loadModel } from '@/lib/model';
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

        const model = await loadModel();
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

        const course = (model as any).courses?.[0];
        const today = new Date().toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
        const averageOfClass = students.length
            ? Math.round(students.reduce((sum, student) => sum + (averageScore(model, student.id) ?? 0), 0) / students.length)
            : 0;
        const fullMarkers = students.filter((student) => quizzes.length && passedCount(model, student.id) === quizzes.length).length;

        const buffer = await buildClassReportPdf({
            title: 'تقرير أداء الفصل - منصة مستوى',
            subtitle: `مقرر ${course?.name || 'المقرر'} - ${arDigits(students.length)} طالباً - ${arDigits(quizzes.length)} اختبارات`,
            className: `الفصل الدراسي ${course?.term || ''}`.trim(),
            dateLine: today,
            summary: `الأعمدة الأخيرة: درجة كل وحدة | متوسط الفصل ${arDigits(averageOfClass)} بالمئة - ${arDigits(fullMarkers)} طالباً أتمّوا كل الاختبارات`,
            columns: [
                { key: 'n', label: '#', width: 26 },
                { key: 'name', label: 'الطالب', width: 106 },
                { key: 'email', label: 'البريد الجامعي', width: 132 },
                { key: 'no', label: 'الرقم', width: 72 },
                { key: 'attempts', label: 'محاولات', width: 62 },
                { key: 'avg', label: 'المتوسط', width: 68 },
                { key: 'passed', label: 'مجتاز', width: 52 },
                { key: 'progress', label: 'التقدم', width: 56 },
                { key: 'verdict', label: 'الحالة', width: 78 },
                ...quizzes.map((quiz, index) => ({ key: quiz.id, label: `و${toAr(index + 1)}`, width: 56 })),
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
        console.error('[class-pdf]', error);
        const message = error instanceof Error ? error.message : String(error);
        return new Response(JSON.stringify({ error: 'PDF export failed', detail: message }), {
            status: 500, headers: { 'content-type': 'application/json' },
        });
    }
}
