// Menjalankan migrasi database sebelum build. Dipanggil otomatis oleh `npm run build`.
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    "\nDATABASE_URL belum ada. Tambahkan database Neon dari tab Storage di Vercel, lalu deploy ulang.\n"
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
