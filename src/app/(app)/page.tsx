import Link from "next/link";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  accountBalances,
  allLedgers,
  liveDrivers,
  missingAttendance,
  reminderLink,
  statusesFor,
  syncRecentWeeks,
} from "@/lib/kas";
import { addDays, fmtDate, fmtDay, todayWIB, weekEndOf, weekStartOf } from "@/lib/dates";
import { rupiah } from "@/lib/format";
import { Flash, StatusBadge, WaButton } from "@/components/ui";

const { dues, transactions } = schema;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  await syncRecentWeeks();

  const today = todayWIB();
  const thisWeek = weekEndOf(today);
  const lastWeek = addDays(thisWeek, -7);
  const monthStart = today.slice(0, 8) + "01";

  const [balances, ledgers, drivers, missingToday, missingYesterday] = await Promise.all([
    accountBalances(),
    allLedgers(),
    liveDrivers(),
    missingAttendance(today),
    missingAttendance(addDays(today, -1)),
  ]);
  const statuses = await statusesFor(drivers);

  const totalBalance = balances.filter((b) => !b.account.archived).reduce((s, b) => s + b.balance, 0);

  // Minggu ini dan minggu lalu: target vs yang sudah lunas.
  function weekSummary(week: string) {
    let target = 0, paid = 0, billed = 0, settled = 0;
    for (const l of ledgers.values()) {
      for (const line of l.lines) {
        if (line.kind !== "mingguan" || line.weekEnd !== week) continue;
        target += line.amount;
        paid += line.paid;
        billed++;
        if (line.state === "lunas") settled++;
      }
    }
    return { target, paid, billed, settled };
  }
  const cur = weekSummary(thisWeek);
  const prev = weekSummary(lastWeek);

  const arrearsList = drivers
    .map((d) => ({ d, l: ledgers.get(d.id) }))
    .filter((x) => x.l && x.l.arrears > 0)
    .sort((a, b) => b.l!.arrears - a.l!.arrears);
  const totalArrears = arrearsList.reduce((s, x) => s + x.l!.arrears, 0);

  const counts = { aktif: 0, nonaktif: 0, libur: 0, belum: 0 };
  for (const d of drivers) {
    const s = statuses.get(d.id);
    if (s?.code === "aktif") counts.aktif++;
    else if (s?.code === "nonaktif") counts.nonaktif++;
    else if (s?.code === "libur") counts.libur++;
    else counts.belum++;
  }

  // 8 minggu terakhir: target tagihan vs uang setoran yang masuk di minggu itu.
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (7 - i)));
  const firstStart = weekStartOf(weeks[0]);
  const [targetRows, payRows, monthRows, recent] = await Promise.all([
    db
      .select({ week: dues.weekEnd, total: sql<string>`sum(${dues.amount})` })
      .from(dues)
      .where(and(eq(dues.kind, "mingguan"), gte(dues.weekEnd, weeks[0])))
      .groupBy(dues.weekEnd),
    db
      .select({ day: transactions.day, amount: transactions.amount })
      .from(transactions)
      .where(
        and(
          eq(transactions.type, "masuk"),
          sql`${transactions.driverId} is not null`,
          gte(transactions.day, firstStart),
          lte(transactions.day, thisWeek)
        )
      ),
    db
      .select({ type: transactions.type, total: sql<string>`sum(${transactions.amount})` })
      .from(transactions)
      .where(and(gte(transactions.day, monthStart), lte(transactions.day, today)))
      .groupBy(transactions.type),
    db.select().from(transactions).orderBy(desc(transactions.day), desc(transactions.id)).limit(6),
  ]);
  const targetByWeek = new Map(targetRows.map((r) => [r.week!, Number(r.total)]));
  const paidByWeek = new Map<string, number>();
  for (const p of payRows) {
    const w = weekEndOf(p.day);
    paidByWeek.set(w, (paidByWeek.get(w) ?? 0) + p.amount);
  }
  const chart = weeks.map((w) => ({ w, target: targetByWeek.get(w) ?? 0, got: paidByWeek.get(w) ?? 0 }));
  const max = Math.max(1, ...chart.map((c) => Math.max(c.target, c.got)));
  const monthIn = Number(monthRows.find((r) => r.type === "masuk")?.total ?? 0);
  const monthOut = Number(monthRows.find((r) => r.type === "keluar")?.total ?? 0);
  const driverName = new Map(drivers.map((d) => [d.id, d.name]));

  return (
    <div>
      <Flash msg={msg} />
      <div className="page-head">
        <div>
          <h1>Dashboard kas</h1>
          <p className="muted">{fmtDay(today)} · minggu kas {fmtDate(weekStartOf(thisWeek), false)} sampai Jumat {fmtDate(thisWeek)}</p>
        </div>
        <div className="row">
          <Link className="btn yellow" href="/absen">Isi absen hari ini</Link>
          <Link className="btn primary" href="/kas#tambah">Catat transaksi</Link>
        </div>
      </div>

      {drivers.length === 0 && (
        <div className="card yellow" style={{ marginBottom: 16 }}>
          <h3>Mulai dari sini</h3>
          <p style={{ margin: 0 }}>
            Isi saldo awal tiap tempat uang di <Link href="/pengaturan">Pengaturan</Link>, lalu tambahkan driver dan
            tunggakan lamanya di <Link href="/driver">Driver</Link>.
          </p>
        </div>
      )}

      {(missingToday > 0 || missingYesterday > 0) && drivers.length > 0 && (
        <div className="card yellow" style={{ marginBottom: 16 }}>
          <strong>Absen belum lengkap.</strong>{" "}
          {missingYesterday > 0 && <>Kemarin {missingYesterday} driver belum diisi. </>}
          {missingToday > 0 && <>Hari ini {missingToday} driver belum diisi. </>}
          Hari yang belum diisi tidak dihitung, jadi tagihan dan status driver bisa kurang tepat.{" "}
          <Link href={`/absen?day=${missingYesterday > 0 ? addDays(today, -1) : today}`}>Isi sekarang</Link>
        </div>
      )}

      <div className="grid grid-4">
        <div className="card green">
          <div className="stat-label">Saldo kas</div>
          <div className="stat-value">{rupiah(totalBalance)}</div>
          <div className="small">
            Bulan ini masuk {rupiah(monthIn)}, keluar {rupiah(monthOut)}
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Setoran minggu ini</div>
          <div className="stat-value">
            {rupiah(cur.paid)} <span className="small muted">/ {rupiah(cur.target)}</span>
          </div>
          <div className="progress">
            <span style={{ width: `${cur.target ? Math.round((cur.paid / cur.target) * 100) : 0}%` }} />
          </div>
          <div className="small" style={{ marginTop: 6 }}>
            {cur.settled} dari {cur.billed} driver lunas · jatuh tempo Jumat {fmtDate(thisWeek, false)}
          </div>
        </div>
        <div className={`card ${totalArrears > 0 ? "red" : ""}`}>
          <div className="stat-label">Total tunggakan</div>
          <div className="stat-value">{rupiah(totalArrears)}</div>
          <div className="small">
            {arrearsList.length} driver · minggu lalu lunas {prev.settled} dari {prev.billed}
          </div>
        </div>
        <div className="card yellow">
          <div className="stat-label">Driver</div>
          <div className="stat-value">{counts.aktif} aktif</div>
          <div className="small">
            {counts.nonaktif} nonaktif · {counts.libur} libur kas · {counts.belum} belum ada absen
          </div>
        </div>
      </div>

      <div className="grid grid-2 section">
        <div className="card">
          <h2>Setoran 8 minggu terakhir</h2>
          <p className="small muted" style={{ marginTop: 0 }}>
            Batang = setoran driver yang masuk di minggu itu. Garis putus-putus = target tagihan minggu itu.
          </p>
          <div className="bars">
            {chart.map((c) => {
              const h = Math.round((c.got / max) * 100);
              const t = Math.round((c.target / max) * 100);
              const low = c.target > 0 && c.got < c.target;
              return (
                <div className="bar-col" key={c.w}>
                  <div className="bar-val">{c.got ? (c.got / 1000).toLocaleString("id-ID") + "rb" : "0"}</div>
                  <div className="bar-track">
                    <div className={`bar ${low ? "low" : ""}`} style={{ height: `${Math.max(h, c.got ? 3 : 0)}%` }} />
                    {c.target > 0 && <div className="bar-target" style={{ bottom: `${t}%` }} />}
                  </div>
                  <div className="bar-label">{fmtDate(c.w, false)}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="row between">
            <h2>Tunggakan</h2>
            <Link className="small" href="/tagihan">Lihat tagihan</Link>
          </div>
          {arrearsList.length === 0 ? (
            <p className="muted">Tidak ada tunggakan. Semua tagihan yang sudah lewat Jumat-nya lunas.</p>
          ) : (
            <div className="stack">
              {arrearsList.slice(0, 8).map(({ d, l }) => (
                <div key={d.id} className="row between" style={{ borderBottom: "2px solid var(--ink)", paddingBottom: 8 }}>
                  <div>
                    <Link href={`/driver/${d.id}`}><strong>{d.name}</strong></Link>{" "}
                    <StatusBadge status={statuses.get(d.id)} />
                    <div className="small muted">
                      {l!.lines.filter((x) => x.overdue && x.remaining > 0).length} tagihan belum lunas
                    </div>
                  </div>
                  <div className="row">
                    <strong>{rupiah(l!.arrears)}</strong>
                    <WaButton href={reminderLink(d, l!)} label="WA" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2>Saldo per tempat uang</h2>
          <Link className="small" href="/pengaturan">Atur</Link>
        </div>
        <div className="grid grid-4">
          {balances
            .filter((b) => !b.account.archived)
            .map((b) => (
              <div className="card" key={b.account.id}>
                <div className="stat-label">{b.account.name}</div>
                <div className="stat-value" style={{ fontSize: 22 }}>{rupiah(b.balance)}</div>
              </div>
            ))}
        </div>
      </div>

      <div className="section">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2>Transaksi terakhir</h2>
          <Link className="small" href="/kas">Buku kas lengkap</Link>
        </div>
        {recent.length === 0 ? (
          <p className="muted">Belum ada transaksi.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th className="num">Jumlah</th></tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id}>
                    <td>{fmtDate(t.day)}</td>
                    <td className="wrap">
                      {t.driverId ? `Setoran ${driverName.get(t.driverId) ?? "driver"}` : t.description || "-"}
                      {t.driverId && t.description ? ` · ${t.description}` : ""}
                    </td>
                    <td><span className="badge gray">{t.category}</span></td>
                    <td className="num">
                      <strong style={{ color: t.type === "masuk" ? "var(--green)" : t.type === "keluar" ? "#c0392b" : undefined }}>
                        {t.type === "keluar" ? "-" : t.type === "masuk" ? "+" : ""}
                        {rupiah(t.amount)}
                      </strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
