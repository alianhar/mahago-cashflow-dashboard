// Semua tanggal disimpan sebagai string "YYYY-MM-DD" dalam waktu WIB (Asia/Jakarta).
// Satu minggu kas = Sabtu sampai Jumat, dan diberi nama dengan tanggal Jumat-nya.

const TZ = "Asia/Jakarta";

export function todayWIB(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function toUTC(d: string): Date {
  return new Date(`${d}T00:00:00Z`);
}

function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: string, n: number): string {
  const x = toUTC(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fromUTC(x);
}

export function isValidDate(d: string | undefined | null): d is string {
  return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toUTC(d).getTime());
}

/** Jumat penutup minggu yang berisi tanggal ini (Sabtu sampai Jumat). */
export function weekEndOf(d: string): string {
  const dow = toUTC(d).getUTCDay(); // 0 Minggu ... 5 Jumat, 6 Sabtu
  return addDays(d, (5 - dow + 7) % 7);
}

export function weekStartOf(weekEnd: string): string {
  return addDays(weekEnd, -6);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86_400_000);
}

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const BULAN_PANJANG = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export function fmtDate(d: string, withYear = true): string {
  const x = toUTC(d);
  const s = `${x.getUTCDate()} ${BULAN[x.getUTCMonth()]}`;
  return withYear ? `${s} ${x.getUTCFullYear()}` : s;
}

export function fmtDay(d: string): string {
  return `${HARI[toUTC(d).getUTCDay()]}, ${fmtDate(d)}`;
}

export function fmtMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${BULAN_PANJANG[m - 1]} ${y}`;
}

export function fmtWeek(weekEnd: string): string {
  return `${fmtDate(weekStartOf(weekEnd), false)} sampai ${fmtDate(weekEnd)}`;
}
