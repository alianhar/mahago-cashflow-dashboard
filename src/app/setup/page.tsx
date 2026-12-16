import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { setupAction } from "@/app/actions";
import { Flash, Logo } from "@/components/ui";

export const dynamic = "force-dynamic";

// Hanya bisa dibuka saat belum ada admin sama sekali.
export default async function SetupPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  if ((await db.$count(schema.admins)) > 0) redirect("/login");
  const { msg } = await searchParams;
  return (
    <div className="auth">
      <div className="card stack">
        <Logo />
        <h1>Buat admin pertama</h1>
        <p className="muted small">
          Halaman ini hanya muncul sekali. Setelah admin pertama dibuat, admin lain ditambahkan dari Pengaturan.
        </p>
        <Flash msg={msg} />
        <form action={setupAction} className="stack">
          <div>
            <label htmlFor="name">Nama</label>
            <input id="name" name="name" type="text" required />
          </div>
          <div>
            <label htmlFor="username">Username</label>
            <input id="username" name="username" type="text" autoComplete="username" required />
          </div>
          <div>
            <label htmlFor="password">Password (minimal 8 karakter)</label>
            <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
          </div>
          <button className="btn primary" type="submit">Buat akun</button>
        </form>
      </div>
    </div>
  );
}
