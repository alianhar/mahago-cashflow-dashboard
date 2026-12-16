"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; short: string; icon: React.ReactNode };

const s = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const LINKS: Item[] = [
  { href: "/", label: "Dashboard", short: "Beranda", icon: <svg {...s}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg> },
  { href: "/absen", label: "Absen", short: "Absen", icon: <svg {...s}><rect x="4" y="4" width="16" height="17" rx="2" /><path d="M8 2v4M16 2v4M8 13l3 3 5-6" /></svg> },
  { href: "/tagihan", label: "Tagihan", short: "Tagihan", icon: <svg {...s}><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg> },
  { href: "/driver", label: "Driver", short: "Driver", icon: <svg {...s}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.7.8 2.7 2.5 3 5.2" /></svg> },
  { href: "/kas", label: "Buku kas", short: "Kas", icon: <svg {...s}><rect x="2.5" y="6" width="19" height="13" rx="2" /><path d="M2.5 10h19M6 15h4" /></svg> },
  { href: "/pengaturan", label: "Pengaturan", short: "Atur", icon: <svg {...s}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg> },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

/** Menu di atas untuk layar lebar. */
export function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={isActive(path, l.href) ? "active" : undefined}>
          {l.label}
        </Link>
      ))}
    </>
  );
}

/** Menu bawah untuk HP, seperti aplikasi. */
export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Menu utama">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={isActive(path, l.href) ? "active" : undefined}>
          {l.icon}
          <span>{l.short}</span>
        </Link>
      ))}
    </nav>
  );
}
