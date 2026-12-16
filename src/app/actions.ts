"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentAdmin, endSession, requireAdmin, startSession } from "@/lib/auth";
import { audit, setSetting, syncWeek } from "@/lib/kas";
import { addDays, isValidDate, todayWIB, weekEndOf } from "@/lib/dates";
import { parseRupiah } from "@/lib/format";

const { admins, drivers, attendance, leaves, dues, accounts, transactions } = schema;

function str(fd: FormData, k: string) {
  return String(fd.get(k) ?? "").trim();
}

function back(fd: FormData, fallback: string, msg?: string): never {
  const to = str(fd, "back") || fallback;
  const sep = to.includes("?") ? "&" : "?";
  redirect(msg ? `${to}${sep}msg=${encodeURIComponent(msg)}` : to);
}

/* ------------------------------------------------------------------ akun */

export async function setupAction(fd: FormData) {
  const count = await db.$count(admins);
  if (count > 0) redirect("/login");
  const name = str(fd, "name");
  const username = str(fd, "username").toLowerCase();
  const password = str(fd, "password");
  if (!name || !username || password.length < 8) {
    redirect("/setup?msg=" + encodeURIComponent("Isi nama, username, dan password minimal 8 karakter."));
  }
  const [a] = await db
    .insert(admins)
    .values({ name, username, passwordHash: await bcrypt.hash(password, 10) })
    .returning();
  // Tempat uang bawaan, bisa diubah di Pengaturan.
  await db.insert(accounts).values([
    { name: "Kas tunai", kind: "tunai" },
    { name: "Rekening bank", kind: "bank" },
    { name: "E-wallet", kind: "ewallet" },
    { name: "QRIS", kind: "qris" },
  ]);
  await audit(a.id, "setup");
  await startSession(a.id);
  redirect("/pengaturan?msg=" + encodeURIComponent("Akun admin dibuat. Isi saldo awal dan data driver dulu."));
}

export async function loginAction(fd: FormData) {
  const username = str(fd, "username").toLowerCase();
  const password = str(fd, "password");
  const a = await db.query.admins.findFirst({ where: eq(admins.username, username) });
  if (!a || !(await bcrypt.compare(password, a.passwordHash))) {
    redirect("/login?msg=" + encodeURIComponent("Username atau password salah."));
  }
  await startSession(a.id);
  redirect("/");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

export async function addAdminAction(fd: FormData) {
  const me = await requireAdmin();
  const name = str(fd, "name");
  const username = str(fd, "username").toLowerCase();
  const password = str(fd, "password");
  if (!name || !username || password.length < 8) back(fd, "/pengaturan", "Password minimal 8 karakter.");
  const exists = await db.query.admins.findFirst({ where: eq(admins.username, username) });
  if (exists) back(fd, "/pengaturan", "Username sudah dipakai.");
  await db.insert(admins).values({ name, username, passwordHash: await bcrypt.hash(password, 10) });
  await audit(me.id, "tambah_admin", { username });
  back(fd, "/pengaturan", `Admin ${name} ditambahkan.`);
}

export async function changePasswordAction(fd: FormData) {
  const me = await requireAdmin();
  const oldPw = str(fd, "old");
  const newPw = str(fd, "new");
  if (!(await bcrypt.compare(oldPw, me.passwordHash))) back(fd, "/pengaturan", "Password lama salah.");
  if (newPw.length < 8) back(fd, "/pengaturan", "Password baru minimal 8 karakter.");
  await db.update(admins).set({ passwordHash: await bcrypt.hash(newPw, 10) }).where(eq(admins.id, me.id));
  await audit(me.id, "ganti_password");
  back(fd, "/pengaturan", "Password diganti.");
}

/* ------------------------------------------------------------------ pengaturan */

export async function saveSettingsAction(fd: FormData) {
  const me = await requireAdmin();
  const weekly = parseRupiah(fd.get("weekly_amount"));
  const inactive = parseInt(str(fd, "inactive_days"), 10);
  if (weekly > 0) await setSetting("weekly_amount", weekly);
  if (inactive > 0 && inactive < 31) await setSetting("inactive_days", inactive);
  await audit(me.id, "ubah_pengaturan", { weekly, inactive });
  back(fd, "/pengaturan", "Pengaturan disimpan. Nominal baru berlaku untuk tagihan berikutnya.");
}

export async function saveAccountAction(fd: FormData) {
  const me = await requireAdmin();
  const id = parseInt(str(fd, "id"), 10);
  const name = str(fd, "name");
  const kind = str(fd, "kind") || "lainnya";
  const openingBalance = parseRupiah(fd.get("opening_balance"));
  const archived = fd.get("archived") === "on";
  if (!name) back(fd, "/pengaturan", "Nama tempat uang wajib diisi.");
  if (id) {
    await db.update(accounts).set({ name, kind, openingBalance, archived }).where(eq(accounts.id, id));
  } else {
    await db.insert(accounts).values({ name, kind, openingBalance });
  }
  await audit(me.id, "simpan_tempat_uang", { id, name, openingBalance, archived });
  revalidatePath("/", "layout");
  back(fd, "/pengaturan", "Tempat uang disimpan.");
}

/* ------------------------------------------------------------------ driver */

export async function saveDriverAction(fd: FormData) {
  const me = await requireAdmin();
  const id = parseInt(str(fd, "id"), 10);
  const name = str(fd, "name");
  const phone = str(fd, "phone");
  const notes = str(fd, "notes");
  const isAdmin = fd.get("is_admin") === "on";
  const joinedAt = isValidDate(str(fd, "joined_at")) ? str(fd, "joined_at") : todayWIB();
  if (!name) back(fd, "/driver", "Nama driver wajib diisi.");
  if (id) {
    await db.update(drivers).set({ name, phone, notes, isAdmin, joinedAt }).where(eq(drivers.id, id));
    await audit(me.id, "ubah_driver", { id, name });
    back(fd, `/driver/${id}`, "Data driver disimpan.");
  }
  const [d] = await db.insert(drivers).values({ name, phone, notes, isAdmin, joinedAt }).returning();
  const opening = parseRupiah(fd.get("opening_arrears"));
  if (opening > 0) {
    await db.insert(dues).values({
      driverId: d.id,
      kind: "tunggakan_awal",
      amount: opening,
      note: "Tunggakan sebelum aplikasi dipakai",
    });
  }
  await audit(me.id, "tambah_driver", { id: d.id, name, opening });
  revalidatePath("/", "layout");
  back(fd, `/driver/${d.id}`, `${name} ditambahkan.`);
}

export async function archiveDriverAction(fd: FormData) {
  const me = await requireAdmin();
  const id = parseInt(str(fd, "id"), 10);
  const archived = str(fd, "archived") === "1";
  if (!id) back(fd, "/driver");
  await db.update(drivers).set({ archived }).where(eq(drivers.id, id));
  await audit(me.id, archived ? "driver_keluar" : "driver_kembali", { id });
  await syncWeek(weekEndOf(todayWIB()));
  revalidatePath("/", "layout");
  back(fd, `/driver/${id}`, archived ? "Driver ditandai keluar." : "Driver diaktifkan lagi.");
}

export async function setOpeningArrearsAction(fd: FormData) {
  const me = await requireAdmin();
  const id = parseInt(str(fd, "id"), 10);
  const amount = parseRupiah(fd.get("amount"));
  if (!id) back(fd, "/driver");
  await db.delete(dues).where(and(eq(dues.driverId, id), eq(dues.kind, "tunggakan_awal")));
  if (amount > 0) {
    await db.insert(dues).values({
      driverId: id,
      kind: "tunggakan_awal",
      amount,
      note: "Tunggakan sebelum aplikasi dipakai",
    });
  }
  await audit(me.id, "tunggakan_awal", { id, amount });
  revalidatePath("/", "layout");
  back(fd, `/driver/${id}`, "Tunggakan awal disimpan.");
}

/* ------------------------------------------------------------------ absen */

export async function saveAttendanceAction(fd: FormData) {
  const me = await requireAdmin();
  const day = str(fd, "day");
  if (!isValidDate(day) || day > todayWIB()) back(fd, "/absen", "Tanggal tidak valid.");
  const ids = fd.getAll("driver").map((v) => parseInt(String(v), 10)).filter(Boolean);
  for (const driverId of ids) {
    const hadOrder = fd.get(`order_${driverId}`) === "on";
    const filledPoll = fd.get(`poll_${driverId}`) === "on";
    await db
      .insert(attendance)
      .values({ driverId, day, hadOrder, filledPoll, updatedBy: me.id })
      .onConflictDoUpdate({
        target: [attendance.driverId, attendance.day],
        set: { hadOrder, filledPoll, updatedBy: me.id, updatedAt: new Date() },
      });
  }
  await audit(me.id, "isi_absen", { day, count: ids.length });
  await syncWeek(weekEndOf(day));
  revalidatePath("/", "layout");
  back(fd, `/absen?day=${day}`, `Absen ${ids.length} driver disimpan.`);
}

/* ------------------------------------------------------------------ libur kas */

export async function addLeaveAction(fd: FormData) {
  const me = await requireAdmin();
  const driverId = parseInt(str(fd, "driver_id"), 10);
  const reason = str(fd, "reason") || "Libur";
  const start = str(fd, "start");
  const end = str(fd, "end");
  if (!driverId) back(fd, "/driver");
  if (!isValidDate(start)) back(fd, `/driver/${driverId}`, "Tanggal mulai libur wajib diisi.");
  const startWeek = weekEndOf(start);
  const endWeek = isValidDate(end) ? weekEndOf(end) : null;
  if (endWeek && endWeek < startWeek) back(fd, `/driver/${driverId}`, "Tanggal selesai sebelum tanggal mulai.");
  await db.insert(leaves).values({ driverId, reason, startWeek, endWeek, createdBy: me.id });
  await audit(me.id, "tambah_libur", { driverId, reason, startWeek, endWeek });
  await resyncRange(startWeek, endWeek);
  revalidatePath("/", "layout");
  back(fd, `/driver/${driverId}`, "Libur kas dicatat.");
}

export async function endLeaveAction(fd: FormData) {
  const me = await requireAdmin();
  const id = parseInt(str(fd, "id"), 10);
  const l = await db.query.leaves.findFirst({ where: eq(leaves.id, id) });
  if (!l) back(fd, "/driver");
  const remove = str(fd, "remove") === "1";
  const thisWeek = weekEndOf(todayWIB());
  if (remove) {
    await db.delete(leaves).where(eq(leaves.id, id));
  } else {
    // Selesai minggu lalu, jadi minggu ini kembali ditagih kalau aktif.
    const endWeek = addDays(thisWeek, -7);
    if (endWeek < l.startWeek) await db.delete(leaves).where(eq(leaves.id, id));
    else await db.update(leaves).set({ endWeek }).where(eq(leaves.id, id));
  }
  await audit(me.id, remove ? "hapus_libur" : "akhiri_libur", { id });
  await resyncRange(l.startWeek, l.endWeek);
  revalidatePath("/", "layout");
  back(fd, `/driver/${l.driverId}`, remove ? "Libur kas dihapus." : "Libur kas diakhiri.");
}

async function resyncRange(startWeek: string, endWeek: string | null) {
  const thisWeek = weekEndOf(todayWIB());
  const last = endWeek && endWeek < thisWeek ? endWeek : thisWeek;
  let w = startWeek;
  let guard = 0;
  while (w <= last && guard++ < 60) {
    await syncWeek(w);
    w = addDays(w, 7);
  }
}

export async function syncWeekAction(fd: FormData) {
  await requireAdmin();
  const week = str(fd, "week");
  if (isValidDate(week)) await syncWeek(weekEndOf(week));
  revalidatePath("/", "layout");
  back(fd, `/tagihan?week=${week}`, "Tagihan minggu ini dihitung ulang.");
}

/* ------------------------------------------------------------------ kas */

export async function addTransactionAction(fd: FormData) {
  const me = await requireAdmin();
  const type = str(fd, "type");
  const day = str(fd, "day");
  const amount = parseRupiah(fd.get("amount"));
  const accountId = parseInt(str(fd, "account_id"), 10);
  const toAccountId = parseInt(str(fd, "to_account_id"), 10) || null;
  const driverId = parseInt(str(fd, "driver_id"), 10) || null;
  let category = str(fd, "category");
  const description = str(fd, "description");

  if (!["masuk", "keluar", "pindah"].includes(type)) back(fd, "/kas", "Jenis transaksi tidak dikenal.");
  if (!isValidDate(day)) back(fd, "/kas", "Tanggal wajib diisi.");
  if (amount <= 0) back(fd, "/kas", "Jumlah harus lebih dari 0.");
  if (!accountId) back(fd, "/kas", "Pilih tempat uang.");
  if (type === "pindah") {
    if (!toAccountId || toAccountId === accountId) back(fd, "/kas", "Pilih tempat uang tujuan yang berbeda.");
    category = "Pindah saldo";
  }
  if (driverId && type === "masuk") category = "Setoran driver";
  if (!category) category = type === "masuk" ? "Pemasukan lain" : "Lainnya";

  await db.insert(transactions).values({
    day,
    type,
    accountId,
    toAccountId: type === "pindah" ? toAccountId : null,
    category,
    amount,
    description,
    driverId: type === "masuk" ? driverId : null,
    createdBy: me.id,
  });
  await audit(me.id, "tambah_transaksi", { type, day, amount, category, driverId });
  revalidatePath("/", "layout");
  back(fd, "/kas", "Transaksi dicatat.");
}

export async function deleteTransactionAction(fd: FormData) {
  const me = await requireAdmin();
  const id = parseInt(str(fd, "id"), 10);
  if (!id) back(fd, "/kas");
  const t = await db.query.transactions.findFirst({ where: eq(transactions.id, id) });
  if (t) {
    await db.delete(transactions).where(eq(transactions.id, id));
    await audit(me.id, "hapus_transaksi", t);
  }
  revalidatePath("/", "layout");
  back(fd, "/kas", "Transaksi dihapus.");
}

export async function whoAmI() {
  return currentAdmin();
}
