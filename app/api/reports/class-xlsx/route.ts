import { currentUser } from '@/lib/auth';
import { fail, HttpError } from '@/lib/http';
import { loadModel, teacherSnapshot } from '@/lib/model';
import { approvedStudents, averageScore, bestScore, orderedQuizzes, passedCount, studentVerdict, syncCatalog, toAr } from '@/src/logic';
import { buildXlsx } from '@/lib/xlsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const user = await currentUser();
        if (!user) throw new HttpError(401, 'لازم تسجّل دخول الأول');
        if (user.role !== 'teacher') throw new HttpError(403, 'التصدير للمعلم فقط');

        // Same class the teacher sees on screen: his own course, not every course in the platform.
        const model = teacherSnapshot(await loadModel(), user.id);
        syncCatalog(model.quizzes, model.questions);
        const students = approvedStudents(model).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        const quizzes = orderedQuizzes();
        // The auto-created course is already named «مقرر …», so the prefix is added only once.
        const courseName = ((model as any).courses || []).find((item: any) => item.teacherId === user.id)?.name || 'المقرر';
        const courseLabel = courseName.startsWith('مقرر') ? courseName : `مقرر ${courseName}`;

        const header = ['#', 'الطالب', 'البريد الجامعي', 'الرقم الجامعي', 'عدد المحاولات', 'متوسط الدرجات', 'اختبارات مجتازة', 'نسبة التقدم', 'الحالة'];
        quizzes.forEach((quiz, index) => header.push(`اختبار ${toAr(index + 1)}`));

        const rows: (string | number | null)[][] = [
            ['تقرير أداء الفصل — منصة مستوى'],
            [`${courseLabel} · ${toAr(students.length)} طالباً · ${toAr(quizzes.length)} اختبارات`],
            [],
            header,
        ];

        students.forEach((student, index) => {
            const attempts = model.attempts.filter((attempt) => attempt.studentId === student.id && attempt.status === 'submitted').length;
            const average = averageScore(model, student.id);
            const passed = passedCount(model, student.id);
            const progress = quizzes.length ? Math.round((passed / quizzes.length) * 100) : 0;
            const row: (string | number | null)[] = [
                index + 1,
                student.name,
                student.email,
                student.studentNo || '',
                attempts,
                average === null ? '—' : average,
                passed,
                `${progress}%`,
                studentVerdict(average).label,
            ];
            quizzes.forEach((quiz) => {
                const score = bestScore(model, student.id, quiz.id);
                row.push(score === null ? '—' : score);
            });
            rows.push(row);
        });

        const buffer = buildXlsx('نتائج الفصل', rows, { rightToLeft: true });
        const body = new Uint8Array(buffer);
        return new Response(body, {
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': 'attachment; filename="mostawa-class-results.xlsx"',
                'Cache-Control': 'no-store',
            },
        });
    } catch (error) {
        return fail(error);
    }
}
