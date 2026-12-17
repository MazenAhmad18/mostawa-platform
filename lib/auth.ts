import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { query } from './db';

export const SESSION_COOKIE = 'mostawa_session';
const SESSION_DAYS = 30;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export function hashPassword(password: string): string {
    const salt = crypto.randomBytes(16);
    const key = crypto.scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
    return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
    try {
        const [scheme, n, r, p, salt, hash] = stored.split('$');
        if (scheme !== 'scrypt') return false;
        const expected = Buffer.from(hash, 'base64');
        const actual = crypto.scryptSync(password, Buffer.from(salt, 'base64'), expected.length, {
            N: Number(n), r: Number(r), p: Number(p),
        });
        return crypto.timingSafeEqual(expected, actual);
    } catch {
        return false;
    }
}

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

export async function createSession(userId: string, userAgent: string | null): Promise<string> {
    const token = crypto.randomBytes(32).toString('base64url');
    const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
    await query(
        'insert into sessions (token_hash, user_id, expires_at, user_agent) values ($1, $2, $3, $4)',
        [sha256(token), userId, expires.toISOString(), userAgent]
    );
    const jar = await cookies();
    jar.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: SESSION_DAYS * 86400,
    });
    return token;
}

export type SessionUser = {
    id: string; name: string; email: string; role: 'student' | 'teacher' | 'admin' | 'staff'; status: string;
    student_no: string | null; academic_year: number | null; group_name: string | null; title: string | null; department: string | null;
    phone: string | null; photo: string | null;
};

export async function currentUser(): Promise<SessionUser | null> {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const { rows } = await query<SessionUser>(
        `select u.id, u.name, u.email, u.role, u.status, u.student_no, u.group_name, u.title, u.department, u.phone, u.photo
           from sessions s join users u on u.id = s.user_id
          where s.token_hash = $1 and s.expires_at > now()`,
        [sha256(token)]
    );
    return rows[0] || null;
}

export async function destroySession(): Promise<void> {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (token) await query('delete from sessions where token_hash = $1', [sha256(token)]);
    jar.delete(SESSION_COOKIE);
}
