import type { AppState } from '@/src/types';
import { buildPerformanceView } from './performance';
import type { PerfView } from './performance';

/**
 * A self-contained synthetic model for the labelled example dashboard.
 *
 * Everything here is invented: names, courses, quizzes and scores. It is built in the browser,
 * never sent to the server, never written anywhere, and the dashboard renders it through the same
 * derivation as the real one, so the example is internally consistent. Because the example replaces
 * the data source entirely, no real figure can appear beside an example figure.
 */

/** Deterministic pseudo-random so the same example renders identically every time. */
function lcg(seed: number) {
    let value = seed;
    return () => {
        value = (value * 1103515245 + 12345) % 2147483648;
        return value / 2147483648;
    };
}

const YEARS = [1, 2, 3, 4];
const STUDENTS_PER_YEAR = [4, 5, 3, 4];
const COURSES = [
    { id: 'demo-c1', name: 'مقرر مثال ١ — مقدمة قواعد البيانات', code: 'DEMO-101', teacher: 'أ. مثال ١', teacherId: 'demo-t1' },
    { id: 'demo-c2', name: 'مقرر مثال ٢ — تحليل وتصميم النظم', code: 'DEMO-201', teacher: 'د. مثال ٢', teacherId: 'demo-t2' },
];
const UNIT_TITLES = ['الوحدة ١ — الأساسيات', 'الوحدة ٢ — النماذج', 'الوحدة ٣ — التطبيع', 'الوحدة ٤ — الاستعلامات', 'الوحدة ٥ — التصميم'];

export function demoState(): AppState {
    const rand = lcg(20261217);
    const users: any[] = [];
    const courses: any[] = [];
    const quizzes: any[] = [];
    const questions: any[] = [];
    const enrollments: any[] = [];
    const attempts: any[] = [];

    for (const course of COURSES) {
        courses.push({
            id: course.id,
            name: course.name,
            code: course.code,
            teacherId: course.teacherId,
            term: 'عرض توضيحي',
            academicYear: null,
        });
        users.push({
            id: course.teacherId, name: course.teacher, email: course.teacherId + '@demo.invalid',
            role: 'teacher', status: 'active', title: 'مدرس (عرض)', academicYear: null,
        });
        UNIT_TITLES.forEach((title, index) => {
            quizzes.push({
                id: course.id + '-q' + (index + 1), courseId: course.id, orderNo: index + 1,
                title: 'اختبار مثال — ' + title, passScore: 60, published: true,
            });
        });
    }

    let studentNo = 1;
    for (const year of YEARS) {
        const count = STUDENTS_PER_YEAR[year - 1];
        for (let i = 0; i < count; i += 1) {
            const id = 'demo-s' + studentNo;
            const name = 'طالب مثال ' + studentNo + ' — سنة ' + year;
            users.push({
                id, name, email: id + '@demo.invalid', role: 'student', status: 'active',
                studentNo: '90' + String(1000 + studentNo), academicYear: year,
            });
            const course = COURSES[studentNo % COURSES.length];
            enrollments.push({
                id: 'demo-e' + studentNo, studentId: id, courseId: course.id, status: 'approved',
                requestedAt: '2026-09-01', decidedAt: '2026-09-02', decidedBy: 'مسؤول (عرض)',
            });
            const ability = 0.55 + rand() * 0.4; // a per-student level, so numbers stay coherent
            for (const quiz of quizzes.filter((item: any) => item.courseId === course.id)) {
                if (rand() < 0.15) continue; // a student who skipped a unit
                const score = Math.max(20, Math.min(100, Math.round((ability + (rand() - 0.5) * 0.25) * 100)));
                attempts.push({
                    id: 'demo-a' + studentNo + '-' + quiz.id,
                    studentId: id, quizId: quiz.id, attemptNo: 1,
                    startedAt: '2026-10-01T09:00:00Z', submittedAt: '2026-10-01T09:12:00Z',
                    score, passed: score >= 60, status: 'submitted',
                    answers: [{
                        questionId: quiz.id + '-x1',
                        correct: score >= 60,
                        questionText: 'سؤال عرض — ' + quiz.title,
                        topic: 'موضوع عرض',
                        options: [],
                    }],
                });
            }
            studentNo += 1;
        }
    }

    return {
        users, courses, quizzes, questions, enrollments, attempts,
        attemptOverrides: [], announcements: [], announcementReads: [],
        sessionUserId: null, activeAttempt: null, lastAttemptId: null,
        selectedStudentId: null, theme: 'dark', notice: null,
        editingQuizId: null,
    } as unknown as AppState;
}

export function demoView(): PerfView {
    return buildPerformanceView(demoState());
}
