import pg from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

type DB = NodePgDatabase<typeof schema>;
const globalForDb = globalThis as unknown as { kasDb?: DB };

// Koneksi dibuat saat pertama dipakai, bukan saat build.
function getDb(): DB {
  if (globalForDb.kasDb) return globalForDb.kasDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diatur.");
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
