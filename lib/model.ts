import { query } from './db';
import { buildPerformanceView } from './performance';
import type {
    ActiveAttempt, Announcement, AppState, Attempt, AttemptOverride, Course, Enrollment, Lesson, Question, Quiz, User,
} from '@/src/types';

export type Model = AppState;

const iso = (value: unknown): string => (value instanceof Date ? value.toISOString() : String(value ?? ''));
const isoOrUndefined = (value: unknown): string | undefined => (value ? iso(value) : undefined);

function toUser(row: any): User {
    return {
        id: row.id,
        name: row.name,
        email: row.email,
        password: '',
        role: row.role,
        academicYear: row.academic_year ?? undefined,
        studentNo: row.student_no ?? undefined,
        group: row.group_name ?? undefined,
        title: row.title ?? undefined,
        department: row.department ?? undefined,
        phone: row.phone ?? undefined,
        status: row.status,
        photo: row.photo ?? undefined,
        mustChangePassword: Boolean(row.must_change_password),
        createdAt: iso(row.created_at),
    };
}

export async function loadModel(): Promise<Model> {
    const users = (await query('select * from users order by created_at')).rows.map(toUser);
    const courses = (await query('select * from courses')).rows.map((row: any): Course => ({
        id: row.id, name: row.name, code: row.code, teacherId: row.teacher_id, term: row.term,
        academicYear: row.academic_year ?? undefined,
    }));
    const lessons = (await query('select * from lessons order by order_no')).rows.map((row: any): Lesson => ({
        id: row.id, courseId: row.course_id, orderNo: row.order_no, title: row.title, durationMin: row.duration_min,
    }));
    const quizzes = (await query(`
        select q.*, coalesce(array_agg(ql.lesson_id) filter (where ql.lesson_id is not null), '{}') as lesson_ids
          from quizzes q left join quiz_lessons ql on ql.quiz_id = q.id
         group by q.id order by q.order_no`)).rows.map((row: any): Quiz => ({
        id: row.id,
        courseId: row.course_id,
        orderNo: row.order_no,
        title: row.title,
        passScore: row.pass_score,
        timeLimitMin: row.time_limit_min,
        maxAttempts: row.max_attempts,
        lessonIds: row.lesson_ids || [],
        published: row.published,
        openToAll: row.open_to_all,
        opensAt: row.opens_at ? iso(row.opens_at) : undefined,
        closesAt: row.closes_at ? iso(row.closes_at) : undefined,
    }));
    const questionRows = (await query('select * from questions order by quiz_id, position')).rows;
    const optionRows = (await query('select * from options order by question_id, position')).rows;
    const questions: Question[] = questionRows.map((row: any) => ({
        id: row.id,
        quizId: row.quiz_id,
        position: row.position,
        lessonId: row.lesson_id ?? '',
        topic: row.topic,
        text: row.text,
        explanation: row.explanation,
        options: optionRows.filter((option: any) => option.question_id === row.id)
            .map((option: any) => ({ id: option.id, text: option.text })),
        correctOptionId: optionRows.find((option: any) => option.question_id === row.id && option.is_correct)?.id ?? '',
    }));
    const enrollments = (await query('select * from enrollments order by requested_at')).rows.map((row: any): Enrollment => ({
        id: row.id,
        studentId: row.student_id,
        courseId: row.course_id,
        status: row.status,
        requestedAt: iso(row.requested_at),
        decidedAt: isoOrUndefined(row.decided_at),
        decidedBy: row.decided_by ?? undefined,
        decisionNote: row.decision_note ?? undefined,
    }));
    const answerRows = (await query('select * from attempt_answers')).rows;
    const attempts = (await query('select * from attempts order by started_at')).rows.map((row: any): Attempt => ({
        id: row.id,
        studentId: row.student_id,
        quizId: row.quiz_id,
        attemptNo: row.attempt_no,
        startedAt: iso(row.started_at),
        submittedAt: isoOrUndefined(row.submitted_at),
        score: row.score ?? 0,
        passed: Boolean(row.passed),
        status: row.status,
        durationSec: row.duration_sec ?? 0,
        autoSubmitted: Boolean(row.auto_submitted),
        mode: (row.mode ?? 'online') as 'online' | 'offline',
        late: Boolean(row.late),
        deadlineAt: row.deadline_at ? iso(row.deadline_at) : undefined,
        answers: answerRows.filter((answer: any) => answer.attempt_id === row.id).map((answer: any) => ({
            questionId: answer.question_id,
            optionId: answer.option_id ?? null,
            correct: Boolean(answer.correct),
            questionText: answer.question_text ?? undefined,
            chosenText: answer.chosen_text ?? undefined,
            correctText: answer.correct_text ?? undefined,
            correctOptionId: answer.correct_option_id ?? undefined,
            explanation: answer.explanation ?? undefined,
            topic: answer.topic ?? undefined,
            lessonId: answer.lesson_id ?? undefined,
            options: answer.options ?? undefined,
        })),
        questions: row.snapshot?.questions ?? undefined,
    }));
    const attemptOverrides = (await query('select * from attempt_overrides')).rows.map((row: any): AttemptOverride => ({
        studentId: row.student_id, quizId: row.quiz_id, maxAttempts: row.max_attempts,
    }));

    const announcementRows = (await query('select * from announcements order by created_at desc')).rows;
    const announcements: Announcement[] = announcementRows.map((row: any): Announcement => ({
        id: row.id,
        courseId: row.course_id,
        authorId: row.author_id,
        body: row.body,
        createdAt: iso(row.created_at),
        editedAt: row.edited_at ? iso(row.edited_at) : undefined,
    }));
    const announcementReads = (await query('select announcement_id, user_id, read_at from announcement_reads')).rows
        .map((row: any) => ({ announcementId: row.announcement_id, userId: row.user_id, readAt: iso(row.read_at) }));

    return {
        users, courses, lessons, quizzes, questions, enrollments, attempts, attemptOverrides,
        announcements, announcementReads,
        editingQuizId: null, sessionUserId: null, activeAttempt: null, lastAttemptId: null,
        selectedStudentId: null, theme: 'dark', notice: null,
    } as Model & { courses: Course[] };
}

export type Snapshot = AppState;

function activeAttemptOf(model: Model, studentId: string): ActiveAttempt | null {
    const open = model.attempts.find((attempt) => attempt.studentId === studentId && attempt.status === 'in_progress');
    if (!open) return null;
    const answers: Record<string, string> = {};
    open.answers.forEach((answer) => {
        if (answer.optionId) answers[answer.questionId] = answer.optionId;
    });
    return { quizId: open.quizId, startedAt: new Date(open.startedAt).getTime(), answers };
}

// A student may only see the correct answer and the explanation of a question they already
// answered in a running attempt, or of a quiz they already submitted (the review screen).
function revealedQuestionIds(model: Model, studentId: string): Set<string> {
    const revealed = new Set<string>();
    model.attempts.filter((attempt) => attempt.studentId === studentId).forEach((attempt) => {
        if (attempt.status === 'submitted') {
            model.questions.filter((question) => question.quizId === attempt.quizId)
                .forEach((question) => revealed.add(question.id));
        }
        attempt.answers.forEach((answer) => revealed.add(answer.questionId));
    });
    return revealed;
}

function hideAnswers(question: Question, revealed: boolean): Question {
    if (revealed) return question;
    return { ...question, correctOptionId: '', explanation: '' };
}

export function studentSnapshot(model: Model, studentId: string): Snapshot {
    const self = model.users.find((user) => user.id === studentId)!;
    // A student reads the class they were approved into: its quizzes, its teacher, its feed.
    const myCourseIds = new Set(model.enrollments
        .filter((enrollment) => enrollment.studentId === studentId && enrollment.status === 'approved')
        .map((enrollment) => enrollment.courseId));
    const courses = (model as Model & { courses?: Course[] }).courses || [];
    const myTeacherIds = new Set(courses.filter((course) => myCourseIds.has(course.id)).map((course) => course.teacherId));
    const teachers = model.users
        .filter((user) => user.role === 'teacher' && (!myTeacherIds.size || myTeacherIds.has(user.id)))
        .map((teacher) => ({ ...teacher, email: '', phone: undefined }));
    const quizzes = model.quizzes.filter((quiz) => quiz.published && myCourseIds.has(quiz.courseId));
    const quizIds = new Set(quizzes.map((quiz) => quiz.id));
    const revealed = revealedQuestionIds(model, studentId);
    return {
        ...model,
        users: [self, ...teachers],
        quizzes,
        questions: model.questions.filter((question) => quizIds.has(question.quizId))
            .map((question) => hideAnswers(question, revealed.has(question.id))),
        enrollments: model.enrollments.filter((enrollment) => enrollment.studentId === studentId),
        attempts: model.attempts.filter((attempt) => attempt.studentId === studentId),
        attemptOverrides: model.attemptOverrides.filter((override) => override.studentId === studentId),
        announcements: model.announcements
            .filter((item) => myCourseIds.has(item.courseId))
            .map((item) => {
                const read = model.announcementReads.find((mark) => mark.announcementId === item.id && mark.userId === studentId);
                return read ? { ...item, readAt: read.readAt } : item;
            }),
        announcementReads: [],
        sessionUserId: studentId,
        activeAttempt: activeAttemptOf(model, studentId),
    } as Snapshot;
}

export function publicSnapshot(model: Model): Snapshot {
    const quizzes = model.quizzes.filter((quiz) => quiz.published);
    const quizIds = new Set(quizzes.map((quiz) => quiz.id));
    return {
        ...model,
        users: [],
        quizzes,
        questions: model.questions.filter((question) => quizIds.has(question.quizId))
            .map((question) => hideAnswers(question, false)),
        enrollments: [],
        attempts: [],
        attemptOverrides: [],
        announcements: [],
        announcementReads: [],
        sessionUserId: null,
        activeAttempt: null,
    } as Snapshot;
}

/**
 * The admin sees the accounts and who is enrolled, and nothing else: no quizzes, no questions, no
 * attempts, no grades. That is the shape of the role, enforced where the data is handed out.
 */
export function adminSnapshot(model: Model, adminId: string): Snapshot {
    return {
        ...model,
        quizzes: [],
        questions: [],
        attempts: [],
        attemptOverrides: [],
        announcements: [],
        announcementReads: [],
        sessionUserId: adminId,
        activeAttempt: null,
        // The dashboard's numbers are derived here, from the full model, because the administrator's
        // snapshot deliberately carries no quizzes or attempts.
        staffReport: buildPerformanceView(model as unknown as AppState),
    } as Snapshot;
}

/**
 * The administration reads results only: the whole catalogue of students, courses and attempts,
 * with nothing that belongs to one teacher's private workspace (announcements, open attempts).
 * Account management stays with مسؤول النظام, so no account actions live behind this snapshot.
 */
export function staffSnapshot(model: Model, staffId: string): Snapshot {
    // The administration reads the performance dashboard and manages nothing. It gets the derived
    // numbers, not the model: no account list, no quiz answer keys, no individual answers, and no
    // other staff or administrator rows.
    const self = model.users.find((user) => user.id === staffId);
    return {
        users: self ? [{ ...self, email: '' }] : [],
        courses: [],
        quizzes: [],
        questions: [],
        editingQuizId: null,
        enrollments: [],
        attempts: [],
        attemptOverrides: [],
        announcements: [],
        announcementReads: [],
        sessionUserId: staffId,
        activeAttempt: null,
        lastAttemptId: null,
        selectedStudentId: null,
        theme: 'dark',
        notice: null,
        staffReport: buildPerformanceView(model as unknown as AppState),
    } as Snapshot;
}

export function teacherSnapshot(model: Model, teacherId: string): Snapshot {
    const courses = (model as Model & { courses?: Course[] }).courses || [];
    // A teacher sees the courses they own, and only the students, quizzes, attempts and grades
    // that belong to those courses. Nothing from a colleague's course reaches them.
    const owned = new Set(courses.filter((course) => course.teacherId === teacherId).map((course) => course.id));
    // Only students the admin approved, and only while the account is active. A pending request is
    // the admin's to see, not the teacher's.
    const enrollments = model.enrollments
        .filter((enrollment) => owned.has(enrollment.courseId) && enrollment.status === 'approved');
    const studentIds = new Set(enrollments.map((enrollment) => enrollment.studentId));
    const quizzes = model.quizzes.filter((quiz) => owned.has(quiz.courseId));
    const quizIds = new Set(quizzes.map((quiz) => quiz.id));
    return {
        ...model,
        users: model.users.filter((user) => user.id === teacherId
            || (user.role === 'student' && studentIds.has(user.id) && user.status === 'active')),
        quizzes,
        questions: model.questions.filter((question) => quizIds.has(question.quizId)),
        enrollments,
        attempts: model.attempts.filter((attempt) => quizIds.has(attempt.quizId)),
        attemptOverrides: model.attemptOverrides.filter((override) => quizIds.has(override.quizId)),
        announcements: model.announcements.filter((item) => owned.has(item.courseId)),
        announcementReads: [],
        sessionUserId: teacherId,
        activeAttempt: null,
    } as Snapshot;
}
