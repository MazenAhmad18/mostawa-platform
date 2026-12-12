import fs from 'node:fs';
import { exec, closeDb, usesPostgres } from './db.mjs';

const file = process.argv[2];
if (!file) {
    console.error('usage: node db/run-sql.mjs <file.sql>');
    process.exit(1);
}
const sql = fs.readFileSync(file, 'utf8');
await exec(sql);
console.log(`applied ${file} to ${usesPostgres() ? 'DATABASE_URL' : 'embedded PGlite'}`);
await closeDb();
