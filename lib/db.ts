import type { Pool } from 'pg';

export type Row = Record<string, any>;
export type QueryFn = <T = Row>(text: string, params?: unknown[]) => Promise<{ rows: T[] }>;

let poolPromise: Promise<Pool> | null = null;
let litePromise: Promise<any> | null = null;
let liteChain: Promise<any> = Promise.resolve();

export function usesPostgres(): boolean {
    return Boolean(process.env.DATABASE_URL);
}

async function pgPool(): Promise<Pool> {
    if (!poolPromise) {
        poolPromise = (async () => {
            const { Pool } = await import('pg');
            const ssl = process.env.PGSSL === 'disable' ? undefined : { rejectUnauthorized: false };
            return new Pool({ connectionString: process.env.DATABASE_URL, max: 5, ssl });
        })();
    }
    return poolPromise;
}

// Local development runs the same SQL against an embedded Postgres (PGlite) so the
// project is runnable with no database server. Production uses DATABASE_URL (Supabase).
async function liteDb(): Promise<any> {
    if (!litePromise) {
        litePromise = (async () => {
            const mod: any = await import('@electric-sql/pglite');
            const dir = process.env.PGLITE_DIR || '.pglite';
            return mod.PGlite.create(dir);
        })();
    }
    return litePromise;
}

export const query: QueryFn = async <T = Row>(text: string, params: unknown[] = []) => {
    if (usesPostgres()) {
        const pool = await pgPool();
        const result = await pool.query(text, params as any[]);
        return { rows: result.rows as T[] };
    }
    const db = await liteDb();
    const result = await db.query(text, params);
    return { rows: result.rows as T[] };
};

export async function exec(sql: string): Promise<void> {
    if (usesPostgres()) {
        const pool = await pgPool();
        await pool.query(sql);
        return;
    }
    const db = await liteDb();
    await db.exec(sql);
}

export async function tx<T>(fn: (q: QueryFn) => Promise<T>): Promise<T> {
    if (usesPostgres()) {
        const pool = await pgPool();
        const client = await pool.connect();
        try {
            await client.query('begin');
            const value = await fn(async (text, params = []) => {
                const result = await client.query(text, params as any[]);
                return { rows: result.rows };
            });
            await client.query('commit');
            return value;
        } catch (error) {
            await client.query('rollback');
            throw error;
        } finally {
            client.release();
        }
    }
    const run = liteChain.then(async () => {
        const db = await liteDb();
        await db.exec('begin');
        try {
            const value = await fn(async (text, params = []) => {
                const result = await db.query(text, params);
                return { rows: result.rows };
            });
            await db.exec('commit');
            return value;
        } catch (error) {
            await db.exec('rollback');
            throw error;
        }
    });
    liteChain = run.catch(() => undefined);
    return run;
}
