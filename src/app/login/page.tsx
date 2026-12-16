import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { currentAdmin } from "@/lib/auth";
import { loginAction } from "@/app/actions";
import { Flash, Logo } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  if (await currentAdmin()) redirect("/");
  if ((await db.$count(schema.admins)) === 0) redirect("/setup");
  const { msg } = await searchParams;
  return (
    <div className="auth">
      <div className="card stack">
        <Logo />
        <h1>Masuk admin</h1>
        <Flash msg={msg} />
        <form action={loginAction} className="stack">
          <div>
            <label htmlFor="username">Username</label>
            <input id="username" name="username" type="text" autoComplete="username" required />
          </div>
          <div>
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <button className="btn primary" type="submit">Masuk</button>
        </form>
      </div>
    </div>
  );
}
