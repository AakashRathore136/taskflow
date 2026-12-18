import { readFileSync } from 'node:fs';
import { db } from './core.js';
await db.query(readFileSync('schema.sql', 'utf8'));
process.exit(0);
