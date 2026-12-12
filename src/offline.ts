/**
 * Everything the browser needs to keep an exam on the phone and hand it back later.
 * The package is a read-only copy for display; the server keeps the answer key and the
 * deadline, and it recomputes the score from its own copy when the result arrives.
 */

export type OfflineQuestion = {
    id: string;
    position: number;
    topic: string;
    text: string;
    explanation: string;
    lessonId: string;
    options: { id: string; text: string }[];
    correctOptionId: string;
};

export type OfflinePackage = {
    attemptId: string;
    token: string;
    deadlineAt: string;
    deviceId: string;
    quiz: { id: string; title: string; timeLimitMin: number; passScore: number };
    questions: OfflineQuestion[];
};

export type QueuedSubmission = {
    token: string;
    quizId: string;
    title: string;
    answers: { questionId: string; optionId: string | null }[];
    clientDurationSec: number;
    submittedAt: string;
    score: number;
    correct: number;
    total: number;
};

const DB_NAME = 'mostawa-offline';
const DB_VERSION = 1;
const PACKAGES = 'packages';
const QUEUE = 'queue';

function open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(PACKAGES)) db.createObjectStore(PACKAGES, { keyPath: 'quiz.id' });
            if (!db.objectStoreNames.contains(QUEUE)) db.createObjectStore(QUEUE, { keyPath: 'token' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function withStore<T>(name: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
        const tx = db.transaction(name, mode);
        const request = run(tx.objectStore(name));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        tx.oncomplete = () => db.close();
    });
}

export function deviceId(): string {
    if (typeof window === 'undefined') return '';
    const key = 'mostawa-device-id';
    let id = window.localStorage.getItem(key);
    if (!id) {
        id = (window.crypto && 'randomUUID' in window.crypto)
            ? window.crypto.randomUUID()
            : `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        window.localStorage.setItem(key, id);
    }
    return id;
}

export const savePackage = (pack: OfflinePackage) => withStore<IDBValidKey>(PACKAGES, 'readwrite', (s) => s.put(pack));
export const listPackages = () => withStore<OfflinePackage[]>(PACKAGES, 'readonly', (s) => s.getAll() as IDBRequest<OfflinePackage[]>);
export const removePackage = (quizId: string) => withStore<undefined>(PACKAGES, 'readwrite', (s) => s.delete(quizId) as IDBRequest<undefined>);

export const queueSubmission = (item: QueuedSubmission) => withStore<IDBValidKey>(QUEUE, 'readwrite', (s) => s.put(item));
export const listQueue = () => withStore<QueuedSubmission[]>(QUEUE, 'readonly', (s) => s.getAll() as IDBRequest<QueuedSubmission[]>);
export const removeQueued = (token: string) => withStore<undefined>(QUEUE, 'readwrite', (s) => s.delete(token) as IDBRequest<undefined>);

export async function downloadPackage(quizId: string): Promise<OfflinePackage> {
    const response = await fetch('/api/offline/download', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ quizId, deviceId: deviceId() }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error || 'مش قادرين ننزّل الاختبار');
    const pack = data as OfflinePackage;
    await savePackage(pack);
    // Warm the offline exam page while we still have a connection, so it opens with none.
    try {
        await fetch('/offline-exam', { headers: { accept: 'text/html' }, credentials: 'same-origin' });
    } catch { /* the page will be cached on first visit instead */ }
    return pack;
}

export type SyncResult = { synced: number; pending: number; late: number };

/** Sends every held result. A token the server already has is dropped from the queue. */
export async function syncQueue(): Promise<SyncResult> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { synced: 0, pending: (await listQueue()).length, late: 0 };
    }
    const items = await listQueue();
    let synced = 0;
    let late = 0;
    for (const item of items) {
        try {
            const response = await fetch('/api/offline/sync', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                    token: item.token,
                    answers: item.answers,
                    clientDurationSec: item.clientDurationSec,
                }),
            });
            if (response.ok) {
                const data = await response.json();
                await removeQueued(item.token);
                await removePackage(item.quizId);
                synced += 1;
                if (data?.late) late += 1;
            } else if (response.status === 404 || response.status === 403) {
                // The server does not know this attempt or it belongs to someone else: drop it
                // rather than retry forever.
                await removeQueued(item.token);
            }
        } catch {
            /* still offline or the request failed: keep it for the next attempt */
        }
    }
    return { synced, pending: (await listQueue()).length, late };
}
