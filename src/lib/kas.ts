import "server-only";
import { and, asc, between, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, todayWIB, weekEndOf, weekStartOf, fmtDate } from "./dates";
import { rupiah, waLink } from "./format";

const { drivers, attendance, leaves, dues, transactions, accounts, settings, auditLog } = schema;

export type Driver = typeof drivers.$inferSelect;
export type Due = typeof dues.$inferSelect;
export type Leave = typeof leaves.$inferSelect;
export type Account = typeof accounts.$inferSelect;

/* ---------------------------------------------------------------- pengaturan */

export const DEFAULTS = { weekly_amount: "7000", inactive_days: "3" };

export async function getSetting(key: keyof typeof DEFAULTS): Promise<number> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, key) });
  return parseInt(row?.value ?? DEFAULTS[key], 10);
}

export async function setSetting(key: keyof typeof DEFAULTS, value: number) {
  await db
    .insert(settings)
    .values({ key, value: String(value) })
    .onConflictDoUpdate({ target: settings.key, set: { value: String(value) } });
}

export async function audit(adminId: number | null, action: string, detail?: unknown) {
  await db.insert(auditLog).values({ adminId, action, detail: detail ?? null });
}

/* ---------------------------------------------------------------- libur kas */

export function leaveCovers(l: Leave, weekEnd: string): boolean {
  return l.startWeek <= weekEnd && (l.endWeek === null || l.endWeek >= weekEnd);
}

/* ---------------------------------------------------------------- tagihan */

/**
 * Buat (atau hapus) tagihan mingguan untuk satu minggu, sesuai aturan:
 * ditagih kalau minimal 1 hari aktif (ada order atau isi absen) dari Sabtu sampai Jumat,
 * dan minggu itu tidak sedang libur kas. Aman dijalankan berulang kali.
 */
export async function syncWeek(weekEnd: string) {
  const amount = await getSetting("weekly_amount");
  const start = weekStartOf(weekEnd);
  const today = todayWIB();
  if (start > today) return; // minggu yang belum mulai

  const activeRows = await db
    .selectDistinct({ driverId: attendance.driverId })
    .from(attendance)
    .where(
      and(
        between(attendance.day, start, weekEnd),
        or(eq(attendance.hadOrder, true), eq(attendance.filledPoll, true))
      )
    );
  const activeIds = new Set(activeRows.map((r) => r.driverId));

  const allLeaves = await db.select().from(leaves).where(lte(leaves.startWeek, weekEnd));
  const onLeave = new Set(allLeaves.filter((l) => leaveCovers(l, weekEnd)).map((l) => l.driverId));

  const liveDrivers = await db.select({ id: drivers.id }).from(drivers).where(eq(drivers.archived, false));
  const shouldBill = liveDrivers.map((d) => d.id).filter((id) => activeIds.has(id) && !onLeave.has(id));

  if (shouldBill.length) {
    await db
      .insert(dues)
      .values(shouldBill.map((driverId) => ({ driverId, kind: "mingguan", weekEnd, amount })))
      .onConflictDoNothing();
  }

  // Tagihan yang sudah tidak berlaku (absen dikoreksi, atau libur kas ditambahkan).
  const existing = await db
    .select({ id: dues.id, driverId: dues.driverId })
    .from(dues)
    .where(and(eq(dues.kind, "mingguan"), eq(dues.weekEnd, weekEnd)));
  const keep = new Set(shouldBill);
  const stale = existing.filter((d) => !keep.has(d.driverId)).map((d) => d.id);
  if (stale.length) await db.delete(dues).where(inArray(dues.id, stale));
}

/** Sinkronkan beberapa minggu terakhir. Dipanggil saat halaman dibuka. */
export async function syncRecentWeeks(count = 3) {
  let w = weekEndOf(todayWIB());
  for (let i = 0; i < count; i++) {
    await syncWeek(w);
    w = addDays(w, -7);
  }
}

export type DueLine = Due & {
  paid: number;
  remaining: number;
  state: "lunas" | "sebagian" | "belum";
  overdue: boolean;
};

export type Ledger = {
  lines: DueLine[];
  totalDue: number;
  totalPaid: number;
  arrears: number; // tunggakan yang sudah lewat Jumat-nya
  openAmount: number; // semua yang belum dibayar, termasuk minggu berjalan
  credit: number; // kelebihan bayar (deposit)
};

/** Hitung status tiap tagihan: pembayaran dipakai untuk tagihan paling lama dulu. */
export function buildLedger(driverDues: Due[], totalPaid: number, today = todayWIB()): Ledger {
  const sorted = [...driverDues].sort((a, b) => {
    const ak = a.kind === "tunggakan_awal" ? "0000" : a.weekEnd ?? "";
    const bk = b.kind === "tunggakan_awal" ? "0000" : b.weekEnd ?? "";
    return ak < bk ? -1 : ak > bk ? 1 : a.id - b.id;
  });
  let pool = totalPaid;
  let arrears = 0;
  let open = 0;
  const lines: DueLine[] = sorted.map((d) => {
    const paid = Math.max(0, Math.min(d.amount, pool));
    pool -= paid;
    const remaining = d.amount - paid;
    const overdue = d.kind === "tunggakan_awal" || (d.weekEnd !== null && d.weekEnd < today);
    if (remaining > 0) {
      open += remaining;
      if (overdue) arrears += remaining;
    }
    return {
      ...d,
      paid,
      remaining,
      state: remaining === 0 ? "lunas" : paid > 0 ? "sebagian" : "belum",
      overdue,
    };
  });
  const totalDue = driverDues.reduce((s, d) => s + d.amount, 0);
  return { lines, totalDue, totalPaid, arrears, openAmount: open, credit: Math.max(0, pool) };
}

export async function paymentsByDriver(): Promise<Map<number, number>> {
  const rows = await db
    .select({ driverId: transactions.driverId, total: sql<string>`sum(${transactions.amount})` })
    .from(transactions)
    .where(and(eq(transactions.type, "masuk"), sql`${transactions.driverId} is not null`))
    .groupBy(transactions.driverId);
  return new Map(rows.map((r) => [r.driverId!, Number(r.total)]));
}

export async function ledgerFor(driverId: number): Promise<Ledger> {
  const [d, p] = await Promise.all([
    db.select().from(dues).where(eq(dues.driverId, driverId)),
    db
      .select({ total: sql<string>`coalesce(sum(${transactions.amount}),0)` })
      .from(transactions)
      .where(and(eq(transactions.type, "masuk"), eq(transactions.driverId, driverId))),
  ]);
  return buildLedger(d, Number(p[0].total));
}

export async function allLedgers(): Promise<Map<number, Ledger>> {
  const [allDues, paid] = await Promise.all([db.select().from(dues), paymentsByDriver()]);
  const byDriver = new Map<number, Due[]>();
  for (const d of allDues) {
    const arr = byDriver.get(d.driverId) ?? [];
    arr.push(d);
    byDriver.set(d.driverId, arr);
  }
  const ids = new Set<number>([...byDriver.keys(), ...paid.keys()]);
  const out = new Map<number, Ledger>();
  for (const id of ids) out.set(id, buildLedger(byDriver.get(id) ?? [], paid.get(id) ?? 0));
  return out;
}

/* ---------------------------------------------------------------- status driver */

export type DriverStatus =
  | { code: "keluar"; label: string }
  | { code: "libur"; label: string }
  | { code: "aktif"; label: string; lastActive: string }
  | { code: "nonaktif"; label: string; since: string }
  | { code: "belum_ada_data"; label: string };

/**
 * Nonaktif kalau N hari berturut-turut (yang sudah diisi admin) tidak ada order dan tidak isi absen.
 * Hari yang belum diisi memutus hitungan, supaya lupa input tidak membuat driver jadi nonaktif.
 */
export function computeStatus(
  driver: Driver,
  rows: { day: string; hadOrder: boolean; filledPoll: boolean }[],
  driverLeaves: Leave[],
  inactiveDays: number,
  today = todayWIB()
): DriverStatus {
  if (driver.archived) return { code: "keluar", label: "Keluar" };
  const leave = driverLeaves.find((l) => leaveCovers(l, weekEndOf(today)));
  if (leave) return { code: "libur", label: `Libur kas: ${leave.reason}` };

  const recorded = rows.filter((r) => r.day <= today).sort((a, b) => (a.day < b.day ? 1 : -1));
  if (!recorded.length) return { code: "belum_ada_data", label: "Belum ada absen" };

  let streak = 0;
  let expected: string | null = null;
  let firstInactive = "";
  for (const r of recorded) {
    if (expected !== null && r.day !== expected) break; // ada hari yang belum diisi
    if (r.hadOrder || r.filledPoll) break;
    streak++;
    firstInactive = r.day;
    expected = addDays(r.day, -1);
  }
  if (streak >= inactiveDays) {
    return { code: "nonaktif", label: `Nonaktif ${streak} hari`, since: firstInactive };
  }
  const lastActive = recorded.find((r) => r.hadOrder || r.filledPoll)?.day ?? recorded[0].day;
  return { code: "aktif", label: "Aktif", lastActive };
}

export async function statusesFor(list: Driver[]): Promise<Map<number, DriverStatus>> {
  const inactiveDays = await getSetting("inactive_days");
  const today = todayWIB();
  const from = addDays(today, -45);
  const ids = list.map((d) => d.id);
  if (!ids.length) return new Map();
  const [rows, lv] = await Promise.all([
    db
      .select()
      .from(attendance)
      .where(and(inArray(attendance.driverId, ids), gte(attendance.day, from), lte(attendance.day, today))),
    db.select().from(leaves).where(inArray(leaves.driverId, ids)),
  ]);
  const out = new Map<number, DriverStatus>();
  for (const d of list) {
    out.set(
      d.id,
      computeStatus(
        d,
        rows.filter((r) => r.driverId === d.id),
        lv.filter((l) => l.driverId === d.id),
        inactiveDays,
        today
      )
    );
  }
  return out;
}

/* ---------------------------------------------------------------- saldo */

export async function accountBalances(): Promise<{ account: Account; balance: number }[]> {
  const accs = await db.select().from(accounts).orderBy(asc(accounts.id));
  const rows = await db
    .select({
      accountId: transactions.accountId,
      toAccountId: transactions.toAccountId,
      type: transactions.type,
      total: sql<string>`sum(${transactions.amount})`,
    })
    .from(transactions)
    .groupBy(transactions.accountId, transactions.toAccountId, transactions.type);
  const bal = new Map(accs.map((a) => [a.id, a.openingBalance]));
  for (const r of rows) {
    const t = Number(r.total);
    if (r.type === "masuk") bal.set(r.accountId, (bal.get(r.accountId) ?? 0) + t);
    else if (r.type === "keluar") bal.set(r.accountId, (bal.get(r.accountId) ?? 0) - t);
    else if (r.type === "pindah") {
      bal.set(r.accountId, (bal.get(r.accountId) ?? 0) - t);
      if (r.toAccountId) bal.set(r.toAccountId, (bal.get(r.toAccountId) ?? 0) + t);
    }
  }
  return accs.map((a) => ({ account: a, balance: bal.get(a.id) ?? 0 }));
}

/* ---------------------------------------------------------------- pesan WA */

export function reminderText(driver: Driver, ledger: Ledger): string {
  const owed = ledger.lines.filter((l) => l.remaining > 0 && l.overdue);
  const today = todayWIB();
  const thisWeek = ledger.lines.find(
    (l) => l.remaining > 0 && !l.overdue && l.weekEnd === weekEndOf(today)
  );
  const lines: string[] = [];
  lines.push(`Halo ${driver.name}, ini pengingat setoran kas mahago.`);
  lines.push("");
  if (owed.length) {
    lines.push("Setoran yang belum lunas:");
    for (const l of owed) {
      const label = l.kind === "tunggakan_awal" ? "Tunggakan sebelumnya" : `Jumat ${fmtDate(l.weekEnd!)}`;
      const extra = l.state === "sebagian" ? ` (sisa dari ${rupiah(l.amount)})` : "";
      lines.push(`- ${label}: ${rupiah(l.remaining)}${extra}`);
    }
    lines.push("");
    lines.push(`Total tunggakan: ${rupiah(ledger.arrears)}`);
  }
  if (thisWeek) {
    lines.push(`Setoran minggu ini (Jumat ${fmtDate(thisWeek.weekEnd!)}): ${rupiah(thisWeek.remaining)}`);
  }
  if (!owed.length && !thisWeek) lines.push("Setoran kamu sudah lunas semua. Terima kasih!");
  lines.push("");
  lines.push("Setoran bisa tunai ke admin, transfer, e-wallet, atau QRIS. Terima kasih.");
  return lines.join("\n");
}

export function reminderLink(driver: Driver, ledger: Ledger): string | null {
  return waLink(driver.phone, reminderText(driver, ledger));
}

/* ---------------------------------------------------------------- lain-lain */

export async function liveDrivers(): Promise<Driver[]> {
  return db.select().from(drivers).where(eq(drivers.archived, false)).orderBy(asc(drivers.name));
}

export async function missingAttendance(day: string): Promise<number> {
  const live = await db
    .select({ id: drivers.id })
    .from(drivers)
    .where(and(eq(drivers.archived, false), lte(drivers.joinedAt, day)));
  if (!live.length) return 0;
  const rec = await db
    .select({ id: attendance.driverId })
    .from(attendance)
    .where(and(eq(attendance.day, day), inArray(attendance.driverId, live.map((d) => d.id))));
  return live.length - rec.length;
}

