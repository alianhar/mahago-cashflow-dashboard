import pg from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

const POOLED = ["DATABASE_URL", "POSTGRES_URL", "POSTGRES_PRISMA_URL"];
const DIRECT = ["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"];

/** Sama dengan scripts/db-url.mjs: terima nama variabel dari Vercel atau Neon, termasuk yang diberi awalan. */
function findDbUrl(env: NodeJS.ProcessEnv): string | undefined {
  const order = [...POOLED, ...DIRECT];
  for (const n of order) if (env[n]) return env[n];
  for (const n of order) {
    const key = Object.keys(env).find((k) => k.endsWith("_" + n) && env[k]);
    if (key) return env[key];
  }
  return undefined;
}

type DB = NodePgDatabase<typeof schema>;
const globalForDb = globalThis as unknown as { kasDb?: DB };

// Koneksi dibuat saat pertama dipakai, bukan saat build.
function getDb(): DB {
  if (globalForDb.kasDb) return globalForDb.kasDb;
  const url = findDbUrl(process.env);
  if (!url) throw new Error("Alamat database (DATABASE_URL) belum diatur.");
  const pool = new pg.Pool({ connectionString: url, max: 3 });
  globalForDb.kasDb = drizzle(pool, { schema });
  return globalForDb.kasDb;
}

export const db = new Proxy({} as DB, {
  get(_t, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(real) : v;
  },
});

export { schema };
