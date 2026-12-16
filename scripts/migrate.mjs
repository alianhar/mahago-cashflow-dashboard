// Menjalankan migrasi database sebelum build. Dipanggil otomatis oleh `npm run build`.
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { findDbUrl, dbLikeKeys } from "./db-url.mjs";

const url = findDbUrl(process.env, { direct: true });
if (!url) {
  const keys = dbLikeKeys();
  console.error(
    "\nAlamat database tidak ditemukan saat build.\n" +
      "Di Vercel: Settings > Environment Variables, pastikan ada DATABASE_URL untuk Production dan Preview,\n" +
      "atau sambungkan database Neon ke project ini dari tab Storage, lalu deploy ulang.\n" +
      (keys.length
        ? `Variabel yang mirip dan terlihat saat build: ${keys.join(", ")}\n`
        : "Tidak ada satu pun variabel database yang terlihat saat build.\n")
  );
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  console.log("Migrasi database selesai.");
} finally {
  await pool.end();
}
