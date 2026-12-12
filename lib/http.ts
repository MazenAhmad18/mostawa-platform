import { NextResponse } from 'next/server';

export class HttpError extends Error {
    status: number;
    code?: string;
    payload?: Record<string, unknown>;
    constructor(status: number, message: string, code?: string, payload?: Record<string, unknown>) {
        super(message);
        this.status = status;
        this.code = code;
        this.payload = payload;
    }
}

export function fail(error: unknown) {
    if (error instanceof HttpError) {
        return NextResponse.json({ error: error.message, code: error.code, ...(error.payload || {}) }, { status: error.status });
    }
    console.error('[mostawa]', error);
    return NextResponse.json({ error: 'حصل خطأ غير متوقع. جرّب تاني.' }, { status: 500 });
}

export async function readBody<T>(request: Request): Promise<T> {
    try {
        return (await request.json()) as T;
    } catch {
        throw new HttpError(400, 'الطلب غير صالح');
    }
}

export function noStore(response: NextResponse) {
    response.headers.set('Cache-Control', 'no-store');
    return response;
}
