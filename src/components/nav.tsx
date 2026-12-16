"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/absen", label: "Absen" },
  { href: "/tagihan", label: "Tagihan" },
  { href: "/driver", label: "Driver" },
  { href: "/kas", label: "Buku kas" },
  { href: "/pengaturan", label: "Pengaturan" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={active ? "active" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </>
  );
}
