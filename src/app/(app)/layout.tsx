import { requireAdmin } from "@/lib/auth";
import { logoutAction } from "@/app/actions";
import { Logo } from "@/components/ui";
import { NavLinks, TabBar } from "@/components/nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Logo />
          <nav className="nav">
            <NavLinks />
          </nav>
          <form action={logoutAction} className="logout">
            <button type="submit" title={`Masuk sebagai ${admin.name}`}>
              Keluar
            </button>
          </form>
        </div>
      </header>
      <main className="wrap">{children}</main>
      <TabBar />
    </>
  );
}
