// Cari alamat database dari variabel yang biasa dibuat Vercel atau Neon.
// Untuk migrasi lebih aman pakai koneksi langsung (tanpa pooler) kalau ada.
const POOLED = ["DATABASE_URL", "POSTGRES_URL", "POSTGRES_PRISMA_URL"];
const DIRECT = ["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"];

function bySuffix(env, names) {
  for (const n of names) {
    const key = Object.keys(env).find((k) => k.endsWith("_" + n) && env[k]);
    if (key) return env[key];
  }
  return undefined;
}

export function findDbUrl(env = process.env, { direct = false } = {}) {
  const order = direct ? [...DIRECT, ...POOLED] : [...POOLED, ...DIRECT];
  for (const n of order) if (env[n]) return env[n];
  return bySuffix(env, order); // misal STORAGE_DATABASE_URL kalau Vercel memberi awalan
}

export function dbLikeKeys(env = process.env) {
  return Object.keys(env).filter((k) => /DATABASE|POSTGRES|^PG/.test(k)).sort();
}
