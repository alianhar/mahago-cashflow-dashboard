import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { syncWeekAction } from "@/app/actions";
import { allLedgers, leaveCovers, reminderLink, syncRecentWeeks, syncWeek } from "@/lib/kas";
import { addDays, fmtDate, fmtWeek, isValidDate, todayWIB, weekEndOf } from "@/lib/dates";
import { rupiah } from "@/lib/format";
import { DueBadge, Flash, WaButton } from "@/components/ui";

export default async function TagihanPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; msg?: string }>;
}) {
  const sp = await searchParams;
  const today = todayWIB();
  const thisWeek = weekEndOf(today);
  const week = isValidDate(sp.week) ? weekEndOf(sp.week) : thisWeek;
  await syncRecentWeeks();
  if (week < addDays(thisWeek, -14) && week <= thisWeek) await syncWeek(week);

  const [drivers, ledgers, lv] = await Promise.all([
    db.select().from(schema.drivers).orderBy(asc(schema.drivers.name)),
    allLedgers(),
    db.select().from(schema.leaves),
  ]);

  const billed = drivers
    .map((d) => {
      const l = ledgers.get(d.id);
      const line = l?.lines.find((x) => x.kind === "mingguan" && x.weekEnd === week);
      return line ? { d, l: l!, line } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const billedIds = new Set(billed.map((b) => b.d.id));
  const onLeave = drivers.filter((d) => !d.archived && lv.some((l) => l.driverId === d.id && leaveCovers(l, week)));
  const notBilled = drivers.filter((d) => !d.archived && !billedIds.has(d.id) && !onLeave.includes(d));

  const target = billed.reduce((s, b) => s + b.line.amount, 0);
  const paid = billed.reduce((s, b) => s + b.line.paid, 0);
  const settled = billed.filter((b) => b.line.state === "lunas").length;

  return (
    <div>
      <Flash msg={sp.msg} />
      <div className="page-head">
        <div>
          <h1>Tagihan Jumat {fmtDate(week)}</h1>
          <p className="muted">Minggu kas {fmtWeek(week)}</p>
        </div>
        <div className="row">
          <Link className="btn sm" href={`/tagihan?week=${addDays(week, -7)}`}>Minggu sebelumnya</Link>
          {week < thisWeek && <Link className="btn sm" href={`/tagihan?week=${addDays(week, 7)}`}>Minggu berikutnya</Link>}
          <form action={syncWeekAction}>
            <input type="hidden" name="week" value={week} />
            <button className="btn sm yellow" type="submit">Hitung ulang</button>
          </form>
        </div>
      </div>

      <div className="grid grid-4">
        <div className="card">
          <div className="stat-label">Ditagih</div>
          <div className="stat-value">{billed.length} driver</div>
          <div className="small">Aktif minimal 1 hari di minggu ini</div>
        </div>
        <div className="card green">
          <div className="stat-label">Terkumpul</div>
          <div className="stat-value">{rupiah(paid)}</div>
          <div className="small">dari target {rupiah(target)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Lunas</div>
          <div className="stat-value">{settled} / {billed.length}</div>
          <div className="small">{week >= today ? "Jatuh tempo Jumat ini" : "Jumat-nya sudah lewat"}</div>
        </div>
        <div className="card yellow">
          <div className="stat-label">Tidak ditagih</div>
          <div className="stat-value">{notBilled.length + onLeave.length}</div>
          <div className="small">{onLeave.length} libur kas · {notBilled.length} tidak aktif atau belum ada absen</div>
        </div>
      </div>

      <div className="section">
        <h2>Driver yang ditagih</h2>
        {billed.length === 0 ? (
          <p className="muted">Belum ada tagihan minggu ini. Tagihan muncul begitu absen driver diisi.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Driver</th><th className="num">Tagihan</th><th className="num">Terbayar</th><th>Status</th><th className="num">Total tunggakan</th><th></th></tr>
              </thead>
              <tbody>
                {billed.map(({ d, l, line }) => (
                  <tr key={d.id}>
                    <td><Link href={`/driver/${d.id}`}><strong>{d.name}</strong></Link></td>
                    <td className="num">{rupiah(line.amount)}</td>
                    <td className="num">{rupiah(line.paid)}</td>
                    <td><DueBadge state={line.state} overdue={line.overdue} /></td>
                    <td className="num">{l.arrears > 0 ? rupiah(l.arrears) : "-"}</td>
                    <td>
                      <div className="row">
                        {line.state !== "lunas" && <Link className="btn sm primary" href={`/driver/${d.id}#bayar`}>Catat bayar</Link>}
                        {line.state !== "lunas" && <WaButton href={reminderLink(d, l)} label="WA" />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(onLeave.length > 0 || notBilled.length > 0) && (
        <div className="grid grid-2 section">
          {onLeave.length > 0 && (
            <div className="card">
              <h3>Libur kas minggu ini</h3>
              <div className="row">
                {onLeave.map((d) => (
                  <Link key={d.id} href={`/driver/${d.id}`} className="badge blue" style={{ textDecoration: "none" }}>
                    {d.name}: {lv.find((l) => l.driverId === d.id && leaveCovers(l, week))?.reason}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {notBilled.length > 0 && (
            <div className="card">
              <h3>Tidak ditagih</h3>
              <p className="small muted" style={{ marginTop: 0 }}>
                Tidak ada hari aktif yang tercatat di minggu ini. Kalau ada yang salah, perbaiki di halaman Absen.
              </p>
              <div className="row">
                {notBilled.map((d) => (
                  <Link key={d.id} href={`/driver/${d.id}`} className="badge gray" style={{ textDecoration: "none" }}>
                    {d.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
