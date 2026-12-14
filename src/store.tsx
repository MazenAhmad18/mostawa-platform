'use client';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { syncCatalog } from './logic';
import type { AppState, Attempt, Question, Quiz, User } from './types';

const emptyState: AppState = {
    users: [], quizzes: [], questions: [], editingQuizId: null, enrollments: [], attempts: [],
    attemptOverrides: [], announcements: [], announcementReads: [], sessionUserId: null, activeAttempt: null, lastAttemptId: null,
    selectedStudentId: null, theme: 'dark', notice: null,
};

type LoginResult = { ok: boolean; error?: string; status?: 'pending' | 'rejected' };

export type AccountDraft = {
    role: 'teacher' | 'student';
    name: string; email: string; password: string;
    studentNo?: string; group?: string; phone?: string; title?: string; department?: string;
    teacherId?: string;
};

export type Store = {
    state: AppState;
    busy: boolean;
    ready: boolean;
    error: string | null;
    /** When the data on screen was taken from the server, if it is a cached copy shown offline. */
    dataAsOf: string | null;
    register: (input: { name: string; email: string; password: string; studentNo: string; phone: string; teacherId: string }) => Promise<{ ok: boolean; errors: Record<string, string> }>;
    login: (email: string, password: string, role: 'student' | 'teacher' | 'admin') => Promise<LoginResult>;
    logout: () => Promise<void>;
    setTheme: (theme: 'dark' | 'light') => void;
    startQuiz: (quizId: string, options?: { restart?: boolean }) => Promise<boolean>;
    setAttemptOverride: (studentId: string, quizId: string, maxAttempts: number | null) => Promise<void>;
    updateStudentNumber: (studentId: string, studentNo: string) => Promise<void>;
    answer: (questionId: string, optionId: string) => Promise<{ ok: boolean; correct?: boolean }>;
    submitQuiz: () => Promise<Attempt | null>;
    approve: (enrollmentId: string) => Promise<boolean>;
    reject: (enrollmentId: string, reason: string) => Promise<boolean>;
    selectStudent: (studentId: string) => void;
    setNotice: (notice: string | null) => void;
    setPhoto: (userId: string, photo: string | null) => Promise<boolean>;
    updateProfile: (userId: string, patch: Partial<Pick<User, 'name' | 'phone' | 'studentNo' | 'group' | 'title' | 'department'>>) => Promise<boolean>;
    changePassword: (userId: string, current: string, next: string) => Promise<{ ok: boolean; error?: string }>;
    saveQuiz: (quiz: Quiz, questions: Question[]) => Promise<{ ok: boolean; error?: string }>;
    deleteQuiz: (quizId: string) => Promise<void>;
    deleteStudent: (studentId: string) => Promise<{ ok: boolean; error?: string }>;
    /** مسؤول النظام: deletes a teacher account, refused while his course still has students. */
    deleteTeacher: (teacherId: string) => Promise<{ ok: boolean; error?: string }>;
    /** مسؤول النظام: creates the teacher and student accounts. */
    createAccount: (input: AccountDraft) => Promise<{ ok: boolean; error?: string; errors?: Record<string, string> }>;
    /** First run only: creates the one admin account when none exists yet. */
    setupAdmin: (input: { name: string; email: string; password: string }) => Promise<{ ok: boolean; error?: string; errors?: Record<string, string> }>;
    /** Stops or restarts a teacher or student account. */
    setAccountActive: (accountId: string, active: boolean) => Promise<{ ok: boolean; error?: string }>;
    /** Moves a student into another teacher's class. */
    moveStudent: (studentId: string, teacherId: string) => Promise<{ ok: boolean; error?: string }>;
    resetStudentPassword: (studentId: string) => Promise<{ ok: boolean; password?: string; name?: string; error?: string }>;
    setQuizPublished: (quizId: string, published: boolean) => Promise<void>;
    setQuizOpenToAll: (quizId: string, openToAll: boolean) => Promise<void>;
    setQuizTiming: (quizId: string, timing: { timeLimitMin: number; opensAt: string | null; closesAt: string | null }) => Promise<{ ok: boolean; error?: string }>;
    selectQuizForEdit: (quizId: string | null) => void;
    postAnnouncement: (body: string) => Promise<{ ok: boolean; error?: string }>;
    editAnnouncement: (id: string, body: string) => Promise<{ ok: boolean; error?: string }>;
    deleteAnnouncement: (id: string) => Promise<void>;
    markAnnouncementsRead: () => Promise<void>;
};

const StoreContext = createContext<Store | null>(null);

// The last good snapshot from the server, so a phone with no connection still shows its content.
const SNAPSHOT_KEY = 'mostawa.snapshot.v1';

function readSnapshot(): { at: string; state: AppState } | null {
    try {
        const raw = localStorage.getItem(SNAPSHOT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && parsed.state ? parsed : null;
    } catch { return null; }
}

function writeSnapshot(state: AppState) {
    try {
        localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ at: new Date().toISOString(), state }));
    } catch { /* storage full or blocked: the live app keeps working */ }
}

function clearSnapshot() {
    try { localStorage.removeItem(SNAPSHOT_KEY); } catch { /* ignore */ }
}

const readSession = (key: string): string | null => {
    try { return window.sessionStorage.getItem(key); } catch { return null; }
};
const writeSession = (key: string, value: string | null) => {
    try { value === null ? window.sessionStorage.removeItem(key) : window.sessionStorage.setItem(key, value); } catch { /* ignore */ }
};

async function call(path: string, body?: unknown, method = 'POST'): Promise<any> {
    const response = await fetch(path, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        credentials: 'same-origin',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error: any = new Error(data.error || 'حصل خطأ. جرّب تاني.');
        error.payload = data;
        error.status = response.status;
        throw error;
    }
    return data;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
    const [server, setServer] = useState<AppState | null>(null);
    const [theme, setThemeState] = useState<'dark' | 'light'>('dark');
    const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const [lastAttemptId, setLastAttemptId] = useState<string | null>(null);
    const [notice, setNoticeState] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dataAsOf, setDataAsOf] = useState<string | null>(null);
    const hydrated = useRef(false);

    useEffect(() => {
        setThemeState((localStorage.getItem('mostawa.theme') as 'dark' | 'light') || 'dark');
        setSelectedStudentId(readSession('mostawa.student'));
        setEditingQuizId(readSession('mostawa.editing'));
        setLastAttemptId(readSession('mostawa.lastAttempt'));
        hydrated.current = true;
    }, []);

    const refresh = useCallback(async () => {
        try {
            const data = await call('/api/bootstrap', undefined, 'GET');
            setServer(data.state);
            setError(null);
            setDataAsOf(null);
            writeSnapshot(data.state);
        } catch (failure) {
            setError((failure as Error).message);
            // No answer from the server: show the last snapshot rather than an empty platform.
            const snapshot = readSnapshot();
            if (snapshot) {
                setServer(snapshot.state);
                setDataAsOf(snapshot.at);
            }
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);

    const state = useMemo<AppState>(() => ({
        ...(server || emptyState),
        theme,
        editingQuizId,
        selectedStudentId,
        lastAttemptId,
        notice,
    }), [server, theme, editingQuizId, selectedStudentId, lastAttemptId, notice]);

    // The catalogue helpers read this registry during render (same contract as the demo build),
    // so it is refreshed on every render rather than in an effect that would render too late.
    syncCatalog(state.quizzes, state.questions);

    const run = useCallback(async (action: () => Promise<any>) => {
        try {
            const result = await action();
            await refresh();
            return result;
        } catch (failure) {
            setError((failure as Error).message);
            return null;
        }
    }, [refresh]);

    const register: Store['register'] = useCallback(async (input) => {
        try {
            const data = await call('/api/auth/register', input);
            await refresh();
            return { ok: true, errors: {} };
        } catch (failure) {
            const payload = (failure as any).payload || {};
            if (payload.errors) return { ok: false, errors: payload.errors };
            return { ok: false, errors: { email: (failure as Error).message } };
        }
    }, [refresh]);

    const login: Store['login'] = useCallback(async (email, password, role) => {
        try {
            await call('/api/auth/login', { email, password, role });
            await refresh();
            return { ok: true };
        } catch (failure) {
            const payload = (failure as any).payload || {};
            return { ok: false, error: (failure as Error).message, status: payload.status };
        }
    }, [refresh]);

    const logout = useCallback(async () => {
        await call('/api/auth/logout', {});
        clearSnapshot();
        setLastAttemptId(null); writeSession('mostawa.lastAttempt', null);
        setSelectedStudentId(null); writeSession('mostawa.student', null);
        await refresh();
    }, [refresh]);

    const setTheme = useCallback((next: 'dark' | 'light') => {
        setThemeState(next);
        try { localStorage.setItem('mostawa.theme', next); } catch { /* ignore */ }
    }, []);

    const startQuiz: Store['startQuiz'] = useCallback(async (quizId, options) => {
        setBusy(true);
        try {
            await call('/api/attempts/start', { quizId, restart: !!options?.restart });
            await refresh();
            return true;
        } catch (failure) {
            setError((failure as Error).message);
            return false;
        } finally {
            setBusy(false);
        }
    }, [refresh]);

    const answer: Store['answer'] = useCallback(async (questionId, optionId) => {
        try {
            const data = await call('/api/attempts/answer', { questionId, optionId });
            await refresh();
            return { ok: true, correct: data.correct };
        } catch (failure) {
            setError((failure as Error).message);
            await refresh();
            return { ok: false };
        }
    }, [refresh]);

    const submitQuiz: Store['submitQuiz'] = useCallback(async () => {
        try {
            const data = await call('/api/attempts/submit', {});
            setLastAttemptId(data.attemptId);
            writeSession('mostawa.lastAttempt', data.attemptId);
            await refresh();
            return (data.attempt as Attempt) || null;
        } catch (failure) {
            setError((failure as Error).message);
            await refresh();
            return null;
        }
    }, [refresh]);

    const decide = useCallback(async (enrollmentId: string, action: 'approve' | 'reject', reason?: string): Promise<boolean> => {
        // The screen tells the admin the request was decided, so it has to know whether the write
        // actually reached the server.
        return Boolean(await run(() => call('/api/enrollments/decide', { enrollmentId, action, reason })));
    }, [run]);

    const saveQuiz: Store['saveQuiz'] = useCallback(async (quiz, questions) => {
        try {
            await call('/api/quizzes/save', { quiz, questions });
            await refresh();
            return { ok: true };
        } catch (failure) {
            return { ok: false, error: (failure as Error).message };
        }
    }, [refresh]);

    const value = useMemo<Store>(() => ({
        state,
        busy,
        ready: server !== null,
        error,
        dataAsOf,
        register,
        login,
        logout,
        setTheme,
        startQuiz,
        setAttemptOverride: async (studentId, quizId, maxAttempts) => {
            await run(() => call('/api/overrides', { studentId, quizId, maxAttempts }));
        },
        updateStudentNumber: async (studentId, studentNo) => {
            await call('/api/students/update', { studentId, studentNo });
            await refresh();
        },
        answer,
        submitQuiz,
        approve: async (enrollmentId) => await decide(enrollmentId, 'approve'),
        reject: async (enrollmentId, reason) => await decide(enrollmentId, 'reject', reason),
        selectStudent: (studentId) => { setSelectedStudentId(studentId); writeSession('mostawa.student', studentId); },
        setNotice: setNoticeState,
        setPhoto: async (userId, photo) => Boolean(await run(() => call('/api/me', { photo }, 'PATCH'))),
        updateProfile: async (userId, patch) => Boolean(await run(() => call('/api/me', patch, 'PATCH'))),
        changePassword: async (userId, current, next) => {
            try {
                await call('/api/auth/password', { current, next });
                // A student who was forced to change a temporary password only leaves that
                // screen once the reloaded state says the change is done.
                await refresh();
                return { ok: true };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        saveQuiz,
        deleteQuiz: async (quizId) => { await run(() => call('/api/quizzes/delete', { quizId })); },
        resetStudentPassword: async (studentId) => {
            try {
                const data = await call('/api/students/reset-password', { studentId });
                return { ok: true, password: data.password, name: data.name };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        deleteStudent: async (studentId) => {
            try {
                await call('/api/students/delete', { studentId });
                await refresh();
                return { ok: true };
            } catch (failure) {
                setError((failure as Error).message);
                return { ok: false, error: (failure as Error).message };
            }
        },
        deleteTeacher: async (teacherId) => {
            try {
                await call('/api/admin/teachers/delete', { teacherId });
                await refresh();
                return { ok: true };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        createAccount: async (input) => {
            try {
                await call('/api/admin/accounts', input);
                await refresh();
                return { ok: true };
            } catch (failure) {
                const payload = (failure as any).payload || {};
                return { ok: false, error: (failure as Error).message, errors: payload.errors };
            }
        },
        setupAdmin: async (input) => {
            try {
                await call('/api/admin/setup', input);
                await refresh();
                return { ok: true };
            } catch (failure) {
                const payload = (failure as any).payload || {};
                return { ok: false, error: (failure as Error).message, errors: payload.errors };
            }
        },
        setAccountActive: async (accountId, active) => {
            try {
                await call('/api/admin/accounts/status', { accountId, active });
                await refresh();
                return { ok: true };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        moveStudent: async (studentId, teacherId) => {
            try {
                await call('/api/admin/students/move', { studentId, teacherId });
                await refresh();
                return { ok: true };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        setQuizPublished: async (quizId, published) => { await run(() => call('/api/quizzes/flags', { quizId, published })); },
        postAnnouncement: async (body) => {
            try {
                await call('/api/announcements', { action: 'create', body });
                await refresh();
                return { ok: true };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        editAnnouncement: async (id, body) => {
            try {
                await call('/api/announcements', { action: 'update', id, body });
                await refresh();
                return { ok: true };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        deleteAnnouncement: async (id) => { await run(() => call('/api/announcements', { action: 'delete', id })); },
        markAnnouncementsRead: async () => {
            try {
                await call('/api/announcements', { action: 'read' });
                await refresh();
            } catch {
                // Offline: the marker simply stays until the page is opened with a connection.
            }
        },
        setQuizTiming: async (quizId, timing) => {
            try {
                await call('/api/quizzes/time', { quizId, ...timing });
                await refresh();
                return { ok: true };
            } catch (failure) {
                return { ok: false, error: (failure as Error).message };
            }
        },
        setQuizOpenToAll: async (quizId, openToAll) => { await run(() => call('/api/quizzes/flags', { quizId, openToAll })); },
        selectQuizForEdit: (quizId) => { setEditingQuizId(quizId); writeSession('mostawa.editing', quizId); },
    }), [state, busy, server, error, dataAsOf, register, login, logout, setTheme, startQuiz, answer, submitQuiz, decide, saveQuiz, run]);

    return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
    const store = useContext(StoreContext);
    if (!store) throw new Error('Store is missing');
    return store;
}
