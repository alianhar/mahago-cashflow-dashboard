import { existsSync } from "fs";
import path from "path";
import type { DriverStatus } from "@/lib/kas";

export function Flash({ msg }: { msg?: string | string[] }) {
  const m = Array.isArray(msg) ? msg[0] : msg;
  if (!m) return null;
  return <div className="flash">{m}</div>;
}

const hasLogo = existsSync(path.join(process.cwd(), "public", "logo.png"));

/** Pakai public/logo.png kalau ada, kalau tidak pakai tulisan. */
export function Logo() {
  return (
    <a href="/" className="logo">
      {hasLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/logo.png" alt="mahago" />
      ) : (
        <span className="logo-mark">mahago</span>
      )}
      <small>KAS</small>
    </a>
  );
}

export function StatusBadge({ status }: { status: DriverStatus | undefined }) {
  if (!status) return null;
  const tone =
    status.code === "aktif"
      ? "green"
      : status.code === "nonaktif"
        ? "red"
        : status.code === "libur"
          ? "blue"
          : "gray";
  return <span className={`badge ${tone}`}>{status.label}</span>;
}

export function DueBadge({ state, overdue }: { state: "lunas" | "sebagian" | "belum"; overdue: boolean }) {
  if (state === "lunas") return <span className="badge green">Lunas</span>;
  if (state === "sebagian") return <span className="badge yellow">Sebagian</span>;
  return overdue ? <span className="badge red">Belum bayar</span> : <span className="badge gray">Minggu berjalan</span>;
}

export function WaButton({ href, label = "Ingatkan via WA" }: { href: string | null; label?: string }) {
  if (!href) {
    return (
      <span className="btn sm" aria-disabled="true" title="Nomor WA driver belum diisi">
        {label}
      </span>
    );
  }
  return (
    <a className="btn sm wa" href={href} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}
