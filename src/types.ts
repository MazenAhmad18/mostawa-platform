export type Role = 'student' | 'teacher' | 'admin' | 'staff';
export type UserStatus = 'pending' | 'active' | 'rejected' | 'inactive';
export type EnrollmentStatus = 'pending' | 'approved' | 'rejected';

export interface User {
    id: string;
    name: string;
    email: string;
    password: string;
    role: Role;
    /** 1..4 — the year the student belongs to; drives the administration dashboard. */
    academicYear?: number;
    studentNo?: string;
    group?: string;
    title?: string;
    department?: string;
    phone?: string;
    status: UserStatus;
    photo?: string;
    /** Set by a teacher's password reset: the student must choose a new password before using the app. */
    mustChangePassword?: boolean;
    createdAt: string;
}

export interface Enrollment {
    id: string;
    studentId: string;
    courseId: string;
    status: EnrollmentStatus;
    requestedAt: string;
    decidedAt?: string;
    decidedBy?: string;
    decisionNote?: string;
}

export interface Option { id: string; text: string }

export interface Question {
    id: string;
    quizId: string;
    position?: number;
    lessonId: string;
    topic: string;
    text: string;
    options: Option[];
    correctOptionId: string;
    explanation: string;
}

export interface Quiz {
    id: string;
    courseId: string;
    orderNo: number;
    title: string;
    passScore: number;
    timeLimitMin: number;
    maxAttempts: number;
    lessonIds: string[];
    published: boolean;
    openToAll: boolean;
    /** When students may start it. Both empty means no window. */
    opensAt?: string;
    closesAt?: string;
}

export interface Lesson { id: string; courseId: string; orderNo: number; title: string; durationMin: number }

export interface Course { id: string; name: string; code: string; teacherId: string; term: string; /** 1..4 — the year this course is taught in. */ academicYear?: number }

export interface Answer {
    questionId: string;
    optionId: string | null;
    correct: boolean;
    // Recorded with the answer so it survives the quiz being edited or its questions replaced.
    questionText?: string;
    chosenText?: string;
    correctText?: string;
    correctOptionId?: string;
    explanation?: string;
    topic?: string;
    lessonId?: string;
    options?: Option[];
}

export interface Attempt {
    id: string;
    studentId: string;
    quizId: string;
    attemptNo: number;
    startedAt: string;
    submittedAt?: string;
    score: number;
    passed: boolean;
    status: 'in_progress' | 'submitted' | 'expired';
    durationSec: number;
    answers: Answer[];
    /** Set when the server closed the attempt automatically at the time limit. */
    autoSubmitted?: boolean;
    /** The exact questions this attempt answered, kept so review survives quiz edits. */
    questions?: Question[];
    /** 'offline' when the attempt was opened on a device to be taken without a connection. */
    mode?: 'online' | 'offline';
    /** Set when the result reached the server after the deadline the server had issued. */
    late?: boolean;
    /** Server-issued deadline for an offline attempt. */
    deadlineAt?: string;
}

export interface ActiveAttempt {
    quizId: string;
    startedAt: number;
    answers: Record<string, string>;
}

export interface AttemptOverride {
    studentId: string;
    quizId: string;
    maxAttempts: number;
}

export interface Announcement {
    id: string;
    courseId: string;
    authorId: string;
    body: string;
    createdAt: string;
    editedAt?: string;
    /** Set on a student's copy when that student has opened the announcements page since it was posted. */
    readAt?: string;
}

import type { PerfView } from '@/lib/performance';

export interface AppState {
    users: User[];
    /** The courses on the platform: one per teacher, each holding its own quizzes and students. */
    courses?: Course[];
    quizzes: Quiz[];
    questions: Question[];
    editingQuizId: string | null;
    enrollments: Enrollment[];
    attempts: Attempt[];
    attemptOverrides: AttemptOverride[];
    announcements: Announcement[];
    announcementReads: { announcementId: string; userId: string; readAt: string }[];
    sessionUserId: string | null;
    activeAttempt: ActiveAttempt | null;
    lastAttemptId: string | null;
    selectedStudentId: string | null;
    theme: 'dark' | 'light';
    notice: string | null;
    staffReport?: PerfView;
}
