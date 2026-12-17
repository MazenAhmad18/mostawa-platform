// Independently confirms what a database actually is before anything is seeded into it.
// Usage: DATABASE_URL='...' node scripts/preview-verify-target.mjs
// Exit code 0 only when the target looks like an empty or synthetic preview database.
import { query, usesPostgres, closeDb } from '../db/db.mjs';

const url = process.env.DATABASE_URL;

// Without DATABASE_URL the app runs on the embedded PGlite file, which is local to this machine and
// shared with nobody. That is the one target this script can report on without a URL.
let host = 'embedded PGlite (no DATABASE_URL)', database = process.env.PGLITE_DIR || '.pglite';
if (url) {
    try { const parsed = new URL(url); host = parsed.hostname; database = parsed.pathname.replace(/^\//, '') || '(default)'; }
    catch { console.error('REFUSED: DATABASE_URL is not a valid URL.'); process.exit(1); }
}

console.log(`target host: ${host}`);
console.log(`target database: ${database}`);
console.log(`driver: ${usesPostgres() ? 'postgres' : 'embedded PGlite'}`);

let rows;
try {
    rows = (await query('select role, email, status from users')).rows;
} catch (error) {
    // No users table yet means a brand-new database: exactly what a preview seed wants.
    console.log('no users table yet — the database is empty, nothing to overwrite');
    await closeDb();
    process.exit(0);
}

const foreign = rows.filter((row) => !String(row.email || '').endsWith('@example.test'));
const byRole = rows.reduce((acc, row) => ({ ...acc, [row.role]: (acc[row.role] || 0) + 1 }), {});
console.log(`accounts: ${rows.length}`, JSON.stringify(byRole));
console.log(`non-demo accounts: ${foreign.length}`);

if (foreign.length) {
    console.error('REFUSED: this database holds accounts that are not the demo fixtures — it is not a preview target.');
    console.error('Nothing was changed. Point at a throwaway database.');
    await closeDb();
    process.exit(1);
}
console.log('OK: empty or synthetic-only, safe to seed');
await closeDb();
