import type { AppState } from '@/src/types';

/**
 * The performance dashboard's numbers, derived once so both the administration role and the
 * system administrator see the same figures. The administration role receives this object from
 * the server instead of the raw model: it needs the year/course/student reporting, not the
 * accounts, the quiz answer keys or the individual answers behind a question.
 */
export type PerfCourseRow = {
    courseId: string; name: string; teacher: string; year: number | null;
    students: number; attempted: number; average: number | null; passRate: number | null;
};
export type PerfUnitRow = {
    quizId: string; courseId: string; orderNo: number; title: string; year: number | null;
    average: number | null; passRate: number | null;
};
export type PerfStudentCourse = { courseId: string; courseName: string; average: number | null; passed: number; total: number };
export type PerfStudentRow = { id: string; name: string; studentNo: string; year: number | null; courses: PerfStudentCourse[] };
export type PerfHardQuestion = { courseId: string; year: number | null; text: string; topic: string; unit: string; wrong: number; total: number; rate: number };
export type PerfYearRow = { year: number; students: number; average: number | null; passRate: number | null; courseIds: string[] };
export type PerfView = {
    years: PerfYearRow[];
    courses: PerfCourseRow[];
    units: PerfUnitRow[];
    students: PerfStudentRow[];
    unassigned: number;
    hardest: PerfHardQuestion[];
    builtAt?: string;
};

function mean(values: number[]): number | null {
    if (!values.length) return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function buildPerformanceView(state: AppState): PerfView {
    const users = state.users || [];
    const byId = new Map(users.map((item) => [item.id, item]));
    const courses = state.courses || [];
    const quizzes = state.quizzes || [];
    const attempts = state.attempts || [];
    const approved = (state.enrollments || []).filter((item) => item.status === 'approved');
    const students = users.filter((item) => item.role === 'student' && item.status === 'active');
    const submitted = attempts.filter((attempt) => attempt.submittedAt);

    const quizzesByCourse = new Map<string, typeof quizzes>();
    for (const quiz of quizzes) {
        const list = quizzesByCourse.get(quiz.courseId) || [];
        list.push(quiz);
        quizzesByCourse.set(quiz.courseId, list);
    }
    const courseQuizzes = (id: string) => quizzesByCourse.get(id) || [];
    const quizIdsOf = (id: string) => new Set(courseQuizzes(id).map((quiz) => quiz.id));

    // Best score a student reached on one quiz, which is what the teacher's report shows.
    const best = new Map<string, number>();
    for (const attempt of submitted) {
        const key = attempt.studentId + '|' + attempt.quizId;
        best.set(key, Math.max(best.get(key) ?? 0, attempt.score));
    }
    const studentQuizKeys = (id: string) => Array.from(best.keys()).filter((key) => key.startsWith(id + '|'));
    const studentAverage = (id: string) => mean(studentQuizKeys(id).map((key) => best.get(key) ?? 0));
    const studentPassedAny = (id: string) => attempts.some((attempt) => attempt.studentId === id && attempt.passed);

    const yearOf = (id: string): number | null => {
        const value = byId.get(id)?.academicYear;
        return value === undefined || value === null ? null : Number(value);
    };

    const enrolledIn = (courseId: string, onlyYear?: number | null) =>
        approved
            .filter((item) => item.courseId === courseId)
            .map((item) => item.studentId)
            .filter((id) => onlyYear === undefined ? true : yearOf(id) === onlyYear);

    const courseRow = (courseId: string, onlyYear: number | null): PerfCourseRow => {
        const course = courses.find((item) => item.id === courseId);
        const enrolled = enrolledIn(courseId, onlyYear);
        const quizIds = quizIdsOf(courseId);
        const averages: number[] = [];
        let attempted = 0;
        for (const id of enrolled) {
            const scores = Array.from(best.entries())
                .filter(([key]) => key.startsWith(id + '|') && quizIds.has(key.split('|')[1]))
                .map(([, value]) => value);
            if (scores.length) { attempted += 1; averages.push(scores.reduce((a, b) => a + b, 0) / scores.length); }
        }
        const passing = enrolled.filter((id) => attempts.some((attempt) =>
            attempt.studentId === id && attempt.passed && quizIds.has(attempt.quizId))).length;
        return {
            courseId,
            name: course?.name || 'مقرر',
            teacher: byId.get(course?.teacherId || '')?.name || '',
            year: onlyYear,
            students: enrolled.length,
            attempted,
            average: mean(averages),
            passRate: attempted ? (passing / attempted) * 100 : null,
        };
    };

    const years: PerfYearRow[] = [1, 2, 3, 4].map((value) => {
        const group = students.filter((item) => Number(item.academicYear ?? 0) === value);
        const averages = group.map((item) => studentAverage(item.id)).filter((value2): value2 is number => value2 !== null);
        const attempted = group.filter((item) => studentQuizKeys(item.id).length).length;
        const passing = group.filter((item) => studentPassedAny(item.id)).length;
        const ids = new Set(group.map((item) => item.id));
        return {
            year: value,
            students: group.length,
            average: mean(averages),
            passRate: attempted ? (passing / attempted) * 100 : null,
            courseIds: Array.from(new Set(approved.filter((item) => ids.has(item.studentId)).map((item) => item.courseId))),
        };
    });

    const courseRows: PerfCourseRow[] = [];
    for (const course of courses) {
        const seen = new Set<number | null>();
        for (const id of enrolledIn(course.id)) seen.add(yearOf(id));
        if (!seen.size) seen.add(null);
        for (const year of Array.from(seen)) courseRows.push(courseRow(course.id, year));
    }

    // Unit and question figures are per year, so a year card never shows another year's numbers.
    const yearBuckets: (number | null)[] = [1, 2, 3, 4, null];
    const units: PerfUnitRow[] = [];
    for (const quiz of quizzes) {
        for (const bucket of yearBuckets) {
            const scores = Array.from(best.entries())
                .filter(([key]) => key.endsWith('|' + quiz.id) && yearOf(key.split('|')[0]) === bucket)
                .map(([, value]) => value);
            if (!scores.length && bucket !== null) continue;
            const pass = scores.filter((value) => value >= (quiz.passScore ?? 50)).length;
            units.push({
                quizId: quiz.id,
                courseId: quiz.courseId,
                orderNo: quiz.orderNo,
                title: quiz.title,
                year: bucket,
                average: mean(scores),
                passRate: scores.length ? (pass / scores.length) * 100 : null,
            });
        }
    }

    const studentRows: PerfStudentRow[] = students.map((item) => {
        const mine = approved.filter((enrollment) => enrollment.studentId === item.id);
        return {
            id: item.id,
            name: item.name,
            studentNo: item.studentNo || '',
            year: yearOf(item.id),
            courses: mine.map((enrollment) => {
                const quizIds = quizIdsOf(enrollment.courseId);
                const scores = Array.from(best.entries())
                    .filter(([key]) => key.startsWith(item.id + '|') && quizIds.has(key.split('|')[1]))
                    .map(([, value]) => value);
                const passed = attempts.filter((attempt) => attempt.studentId === item.id && attempt.passed && quizIds.has(attempt.quizId)).length;
                return {
                    courseId: enrollment.courseId,
                    courseName: courses.find((course) => course.id === enrollment.courseId)?.name || 'مقرر',
                    average: mean(scores),
                    passed,
                    total: quizIds.size,
                };
            }),
        };
    });

    // Which questions the cohort answered wrong most often, with the unit they came from.
    const questionStats = new Map<string, PerfHardQuestion>();
    for (const attempt of submitted) {
        const quiz = quizzes.find((item) => item.id === attempt.quizId);
        for (const answer of attempt.answers || []) {
            if (!answer.questionId) continue;
            const bucket = yearOf(attempt.studentId);
            const key = attempt.quizId + '|' + answer.questionId + '|' + String(bucket);
            const entry = questionStats.get(key) || {
                courseId: quiz?.courseId || '',
                year: bucket,
                text: answer.questionText || 'سؤال',
                topic: answer.topic || '',
                unit: quiz ? 'الوحدة ' + String(quiz.orderNo) : '',
                wrong: 0,
                total: 0,
                rate: 0,
            };
            entry.total += 1;
            if (!answer.correct) entry.wrong += 1;
            questionStats.set(key, entry);
        }
    }
    const hardest: PerfHardQuestion[] = [];
    const perCourse = new Map<string, PerfHardQuestion[]>();
    for (const entry of questionStats.values()) {
        entry.rate = entry.total ? (entry.wrong / entry.total) * 100 : 0;
        const groupKey = entry.courseId + '|' + String(entry.year);
        const list = perCourse.get(groupKey) || [];
        list.push(entry);
        perCourse.set(groupKey, list);
    }
    for (const list of perCourse.values()) {
        list.sort((a, b) => b.rate - a.rate);
        hardest.push(...list.slice(0, 3));
    }

    return {
        years,
        courses: courseRows,
        units,
        students: studentRows,
        unassigned: students.filter((item) => !item.academicYear).length,
        hardest,
        builtAt: new Date().toISOString(),
    };
}
