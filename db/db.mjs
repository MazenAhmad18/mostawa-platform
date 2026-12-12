import fs from 'node:fs';
import path from 'node:path';

// Load .env (if present) so `npm run db:*` uses the same database as the app.
const envPath = path.join(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
}

let pool = null;
let lite = null;

export function usesPostgres() {
    return Boolean(process.env.DATABASE_URL);
}

async function getPg() {
    if (!pool) {
        const { Pool } = await import('pg');
        const ssl = process.env.PGSSL === 'disable' ? undefined : { rejectUnauthorized: false };
        pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, ssl });
    }
    return pool;
}

async function getLite() {
    if (!lite) {
        const { PGlite } = await import('@electric-sql/pglite');
        lite = await PGlite.create(process.env.PGLITE_DIR || '.pglite');
    }
    return lite;
}

export async function query(text, params = []) {
    if (usesPostgres()) {
        const result = await (await getPg()).query(text, params);
        return { rows: result.rows };
    }
    const result = await (await getLite()).query(text, params);
    return { rows: result.rows };
}

export async function exec(sql) {
    if (usesPostgres()) {
        await (await getPg()).query(sql);
        return;
    }
    await (await getLite()).exec(sql);
}

export async function closeDb() {
    if (pool) await pool.end();
    if (lite) await lite.close();
}
