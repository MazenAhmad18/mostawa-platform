import { lessons, questions as seedQuestions, quizzes as seedQuizzes } from './data';
import type { AppState, Attempt, Course, Enrollment, Lesson, Question, Quiz, User } from './types';

// The catalogue lives in the app store (the teacher can create and edit quizzes), so the
// lookup helpers read it from a registry the store keeps in sync instead of the seed data.
let catalog: { quizzes: Quiz[]; questions: Question[] } = { quizzes: seedQuizzes, questions: seedQuestions };

export function syncCatalog(quizzes: Quiz[], questions: Question[]) {
    catalog = { quizzes, questions };
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toAr(value: number | string): string {
    return String(value).replace(/[0-9]/g, (digit) => AR_DIGITS[Number(digit)]);
}

// Arabic plural for a question count: one, two, 3-10, 11-99 and 100+ each take a different form.
export function questionCount(value: number): string {
    const n = Math.max(0, Math.round(value));
    if (n === 1) return 'سؤال واحد';
    if (n === 2) return 'سؤالان';
    if (n >= 3 && n <= 10) return `${toAr(n)} أسئلة`;
    if (n >= 11 && n <= 99) return `${toAr(n)} سؤالًا`;
    return `${toAr(n)} سؤال`;
}

export function pct(value: number): string {
    return `${toAr(Math.round(value))}٪`;
}

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function formatDate(iso: string): string {
    const date = new Date(iso);
    return `${toAr(date.getDate())} ${AR_MONTHS[date.getMonth()]}`;
}

export function formatTime(iso: string): string {
    const date = new Date(iso);
    const hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${toAr(hours)}:${toAr(minutes)}`;
}

export function formatClock(totalSeconds: number): string {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const minutes = Math.floor(safe / 60);
    const seconds = String(safe % 60).padStart(2, '0');
    return `${toAr(String(minutes).padStart(2, '0'))}:${toAr(seconds)}`;
}

export function formatDuration(totalSeconds: number): string {
    if (totalSeconds < 60) return `${toAr(Math.max(1, Math.round(totalSeconds)))} ثانية`;
    const minutes = Math.round(totalSeconds / 60);
    return `${toAr(minutes)} دقيقة`;
}

export function initials(name: string): string {
    const parts = name.replace(/^(د\.|أ\.)\s*/, '').trim().split(/\s+/);
    return parts[0] ? parts[0].charAt(0) : '؟';
}

export function quizQuestions(quizId: string): Question[] {
    return catalog.questions.filter((question) => question.quizId === quizId);
}

// An attempt carries the questions it actually answered. Using them keeps review and analytics
// correct even after the teacher edits the quiz or replaces its questions.
export function attemptQuestions(attempt: Attempt): Question[] {
    if (attempt.questions && attempt.questions.length) return attempt.questions;
    return quizQuestions(attempt.quizId);
}

export function lessonById(id: string): Lesson | undefined {
    return lessons.find((lesson) => lesson.id === id);
}

export function quizById(id: string): Quiz | undefined {
    return catalog.quizzes.find((quiz) => quiz.id === id);
}

export function allQuizzes(): Quiz[] {
    return [...catalog.quizzes].sort((a, b) => a.orderNo - b.orderNo);
}

export function orderedQuizzes(): Quiz[] {
    return catalog.quizzes.filter((quiz) => quiz.published).sort((a, b) => a.orderNo - b.orderNo);
}

export function studentAttempts(state: AppState, studentId: string, quizId?: string): Attempt[] {
    return state.attempts
        .filter((attempt) => attempt.studentId === studentId && (!quizId || attempt.quizId === quizId) && attempt.status === 'submitted')
        .sort((a, b) => (a.submittedAt || '').localeCompare(b.submittedAt || ''));
}

export function passedQuiz(state: AppState, studentId: string, quizId: string): Attempt | undefined {
    return studentAttempts(state, studentId, quizId).find((attempt) => attempt.passed);
}

export function bestScore(state: AppState, studentId: string, quizId: string): number | null {
    const attempts = studentAttempts(state, studentId, quizId);
    if (!attempts.length) return null;
    return Math.max(...attempts.map((attempt) => attempt.score));
}

export function latestAttempt(state: AppState, studentId: string, quizId: string): Attempt | undefined {
    const attempts = studentAttempts(state, studentId, quizId);
    return attempts[attempts.length - 1];
}

export type QuizState = 'locked' | 'available' | 'passed' | 'failed';

// The attempt limit a teacher set for one student on one quiz wins over the quiz default.
export function allowedAttempts(state: AppState, studentId: string, quizId: string): number {
    const override = state.attemptOverrides.find((item) => item.studentId === studentId && item.quizId === quizId);
    if (override) return override.maxAttempts;
    return quizById(quizId)?.maxAttempts ?? 0;
}

export function attemptsLeft(state: AppState, studentId: string, quizId: string): number {
    const quiz = quizById(quizId);
    if (!quiz) return 0;
    const used = studentAttempts(state, studentId, quizId).length;
    return Math.max(0, quiz.maxAttempts - used);
}

export function quizState(state: AppState, studentId: string, quizId: string): QuizState {
    const quiz = quizById(quizId);
    if (!quiz) return 'locked';
    if (passedQuiz(state, studentId, quizId)) return 'passed';
    // A teacher can open a quiz to everyone, which bypasses the unit-order gate.
    if (quiz.openToAll) return studentAttempts(state, studentId, quizId).length ? 'failed' : 'available';
    const ordered = orderedQuizzes();
    const index = ordered.findIndex((item) => item.id === quizId);
    if (index <= 0) return studentAttempts(state, studentId, quizId).length ? 'failed' : 'available';
    const previous = ordered[index - 1];
    if (passedQuiz(state, studentId, previous.id)) {
        return studentAttempts(state, studentId, quizId).length ? 'failed' : 'available';
    }
    return 'locked';
}

export function nextLockedQuiz(state: AppState, studentId: string): Quiz | undefined {
    return orderedQuizzes().find((quiz) => quizState(state, studentId, quiz.id) === 'locked');
}

export function progressPercent(state: AppState, studentId: string): number {
    const list = orderedQuizzes();
    const total = list.length;
    if (!total) return 0;
    const passed = list.filter((quiz) => passedQuiz(state, studentId, quiz.id)).length;
    return Math.round((passed / total) * 100);
}

export function passedCount(state: AppState, studentId: string): number {
    return orderedQuizzes().filter((quiz) => passedQuiz(state, studentId, quiz.id)).length;
}

export function averageScore(state: AppState, studentId: string): number | null {
    const attempts = studentAttempts(state, studentId);
    if (!attempts.length) return null;
    return Math.round(attempts.reduce((sum, attempt) => sum + attempt.score, 0) / attempts.length);
}

export function currentUnit(state: AppState, studentId: string): number {
    return Math.min(passedCount(state, studentId) + 1, Math.max(1, orderedQuizzes().length));
}

export type WeakPoint = { topic: string; lessonId: string; wrongCount: number; mastery: number };

export function attemptWeakPoints(attempt: Attempt, history?: Attempt[]): WeakPoint[] {
    const scope = history && history.length ? history : [attempt];
    const perTopic = new Map<string, { topic: string; lessonId: string; total: number; wrong: number; wrongHere: number }>();

    scope.forEach((item) => {
        attemptQuestions(item).forEach((question) => {
            const answer = item.answers.find((entry) => entry.questionId === question.id);
            const entry = perTopic.get(question.topic) || { topic: question.topic, lessonId: question.lessonId, total: 0, wrong: 0, wrongHere: 0 };
            entry.total += 1;
            if (!answer || !answer.correct) {
                entry.wrong += 1;
                if (item.id === attempt.id) entry.wrongHere += 1;
            }
            perTopic.set(question.topic, entry);
        });
    });

    return [...perTopic.values()]
        .filter((entry) => entry.wrongHere > 0)
        .map((entry) => ({
            topic: entry.topic,
            lessonId: entry.lessonId,
            wrongCount: entry.wrongHere,
            mastery: Math.round(((entry.total - entry.wrong) / entry.total) * 100),
        }))
        .sort((a, b) => b.wrongCount - a.wrongCount || a.mastery - b.mastery);
}

export function studentWeakPoints(state: AppState, studentId: string): WeakPoint[] {
    const attempts = studentAttempts(state, studentId);
    if (!attempts.length) return [];

    const latestByQuiz = new Map<string, Attempt>();
    attempts.forEach((attempt) => latestByQuiz.set(attempt.quizId, attempt));

    const wrongInLatest = new Map<string, { topic: string; lessonId: string; wrongCount: number }>();
    latestByQuiz.forEach((attempt) => {
        attemptQuestions(attempt).forEach((question) => {
            const answer = attempt.answers.find((entry) => entry.questionId === question.id);
            if (!answer || !answer.correct) {
                const entry = wrongInLatest.get(question.topic) || { topic: question.topic, lessonId: question.lessonId, wrongCount: 0 };
                entry.wrongCount += 1;
                wrongInLatest.set(question.topic, entry);
            }
        });
    });

    const totals = new Map<string, { total: number; wrong: number }>();
    attempts.forEach((attempt) => {
        attemptQuestions(attempt).forEach((question) => {
            const answer = attempt.answers.find((entry) => entry.questionId === question.id);
            const entry = totals.get(question.topic) || { total: 0, wrong: 0 };
            entry.total += 1;
            if (!answer || !answer.correct) entry.wrong += 1;
            totals.set(question.topic, entry);
        });
    });

    return [...wrongInLatest.values()]
        .map((entry) => {
            const total = totals.get(entry.topic) || { total: 1, wrong: 1 };
            return {
                topic: entry.topic,
                lessonId: entry.lessonId,
                wrongCount: entry.wrongCount,
                mastery: Math.round(((total.total - total.wrong) / total.total) * 100),
            };
        })
        .sort((a, b) => a.mastery - b.mastery || b.wrongCount - a.wrongCount);
}

export function recommendedLessons(state: AppState, studentId: string): Lesson[] {
    const ids = new Set(studentWeakPoints(state, studentId).map((point) => point.lessonId));
    return lessons.filter((lesson) => ids.has(lesson.id)).sort((a, b) => a.orderNo - b.orderNo);
}

export function studentVerdict(average: number | null): { label: string; tone: 'good' | 'ok' | 'warn' | 'bad' } {
    if (average === null) return { label: 'لم يبدأ', tone: 'ok' };
    if (average >= 85) return { label: 'متفوق', tone: 'good' };
    if (average >= 70) return { label: 'منتظم', tone: 'ok' };
    if (average >= 55) return { label: 'يحتاج متابعة', tone: 'warn' };
    return { label: 'متعثر', tone: 'bad' };
}

export function approvedStudents(state: AppState): User[] {
    const approvedIds = new Set(
        state.enrollments.filter((enrollment) => enrollment.status === 'approved').map((enrollment) => enrollment.studentId)
    );
    return state.users.filter((user) => user.role === 'student' && approvedIds.has(user.id) && user.status === 'active');
}

export function pendingEnrollments(state: AppState): Enrollment[] {
    return state.enrollments
        .filter((enrollment) => enrollment.status === 'pending')
        .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
}

export function recentDecisions(state: AppState): Enrollment[] {
    return state.enrollments
        .filter((enrollment) => enrollment.status !== 'pending' && enrollment.decidedAt)
        .sort((a, b) => (b.decidedAt || '').localeCompare(a.decidedAt || ''))
        .slice(0, 6);
}

export function classAverages(state: AppState): { quiz: Quiz; average: number | null }[] {
    return orderedQuizzes().map((quiz) => {
        const scores = approvedStudents(state)
            .map((student) => bestScore(state, student.id, quiz.id))
            .filter((score): score is number => score !== null);
        return { quiz, average: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null };
    });
}

export function classPassRate(state: AppState): { rate: number; passed: number; total: number } {
    const students = approvedStudents(state);
    const total = orderedQuizzes().length;
    const passed = students.filter((student) => passedCount(state, student.id) === total).length;
    const attempted = students.filter((student) => studentAttempts(state, student.id).length > 0);
    const withPass = students.filter((student) => passedCount(state, student.id) > 0).length;
    return { rate: attempted.length ? Math.round((withPass / attempted.length) * 100) : 0, passed, total: students.length };
}

export function frequentWeakPoints(state: AppState, limit = 4): { topic: string; count: number }[] {
    const tally = new Map<string, number>();
    approvedStudents(state).forEach((student) => {
        studentWeakPoints(state, student.id).forEach((point) => {
            tally.set(point.topic, (tally.get(point.topic) || 0) + point.wrongCount);
        });
    });
    return [...tally.entries()]
        .map(([topic, count]) => ({ topic, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);
}

export function classAverageOfAverages(state: AppState): number | null {
    const averages = approvedStudents(state)
        .map((student) => averageScore(state, student.id))
        .filter((value): value is number => value !== null);
    if (!averages.length) return null;
    return Math.round(averages.reduce((sum, value) => sum + value, 0) / averages.length);
}

/**
 * The course the signed-in person belongs to: the course a student was approved into, or the one
 * a teacher owns. Screens used to print the first course's name, which was right while the
 * platform had a single course and wrong the moment a second teacher existed.
 */
export function myCourse(state: AppState): Course | undefined {
    const courses = state.courses || [];
    const userId = state.sessionUserId;
    if (!userId) return courses[0];
    const user = state.users.find((item) => item.id === userId);
    if (user?.role === 'teacher') return courses.find((course) => course.teacherId === userId) || courses[0];
    const enrollment = state.enrollments.find((item) => item.studentId === userId && item.status === 'approved');
    return courses.find((course) => course.id === enrollment?.courseId) || courses[0];
}

export function enrollmentOf(state: AppState, studentId: string): Enrollment | undefined {
    return state.enrollments.find((enrollment) => enrollment.studentId === studentId);
}

export function userById(state: AppState, id: string | null | undefined): User | undefined {
    if (!id) return undefined;
    return state.users.find((user) => user.id === id);
}

export function validateRegistration(state: AppState, input: {
    name: string; email: string; password: string; confirm: string; studentNo: string; phone: string; terms: boolean;
}): Record<string, string> {
    const errors: Record<string, string> = {};
    const name = input.name.trim();
    if (!name) errors.name = 'الاسم مطلوب';
    else if (name.replace(/\s/g, '').length < 3) errors.name = '٣ أحرف على الأقل';
    else if (!/^[\u0600-\u06FFa-zA-Z\s]+$/.test(name)) errors.name = 'حروف فقط بدون أرقام';
    const email = input.email.trim();
    if (!email) errors.email = 'البريد الإلكتروني مطلوب';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'صيغة البريد غير صحيحة';
    else if (state.users.some((user) => user.email.toLowerCase() === email.toLowerCase())) errors.email = 'هذا البريد مسجل بالفعل';
    if (!input.password) errors.password = 'كلمة المرور مطلوبة';
    else if (input.password.length < 8) errors.password = '٨ أحرف على الأقل';
    else if (!/[0-9]/.test(input.password) || !/[a-zA-Z]/.test(input.password)) errors.password = 'حرف ورقم على الأقل';
    if (input.confirm !== input.password) errors.confirm = 'كلمتا المرور غير متطابقتين';
    const studentNo = input.studentNo.trim();
    if (!studentNo) errors.studentNo = 'الرقم الجامعي مطلوب';
    else if (!/^[0-9]{5,8}$/.test(studentNo)) errors.studentNo = 'الرقم الجامعي لازم يكون من ٥ إلى ٨ أرقام';
    else if (state.users.some((user) => user.studentNo === studentNo)) errors.studentNo = 'الرقم الجامعي مسجل بالفعل';
    if (input.phone && !/^[0-9]{10,15}$/.test(input.phone.trim())) errors.phone = 'أرقام فقط، ١٠ أرقام على الأقل';
    if (!input.terms) errors.terms = 'يجب الموافقة على سياسة الاستخدام';
    return errors;
}
