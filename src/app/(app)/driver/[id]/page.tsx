import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  addLeaveAction,
  addTransactionAction,
  archiveDriverAction,
  endLeaveAction,
  saveDriverAction,
  setOpeningArrearsAction,
} from "@/app/actions";
import { ledgerFor, reminderLink, statusesFor, syncRecentWeeks } from "@/lib/kas";
import { addDays, fmtDate, fmtWeek, todayWIB, weekEndOf } from "@/lib/dates";
import { rupiah } from "@/lib/format";
import { DueBadge, Flash, StatusBadge, WaButton } from "@/components/ui";

const { drivers, transactions, leaves, attendance, accounts } = schema;

export default async function DriverPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const { id: idStr } = await params;
  const { msg } = await searchParams;
  const id = parseInt(idStr, 10);
  if (!id) notFound();
  await syncRecentWeeks();

  const driver = await db.query.drivers.findFirst({ where: eq(drivers.id, id) });
  if (!driver) notFound();

  const today = todayWIB();
  const from = addDays(today, -13);
  const [ledger, statuses, payments, driverLeaves, att, accs] = await Promise.all([
    ledgerFor(id),
    statusesFor([driver]),
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.driverId, id), eq(transactions.type, "masuk")))
      .orderBy(desc(transactions.day), desc(transactions.id)),
    db.select().from(leaves).where(eq(leaves.driverId, id)).orderBy(desc(leaves.startWeek)),
    db.select().from(attendance).where(and(eq(attendance.driverId, id), gte(attendance.day, from))),
    db.select().from(accounts).where(eq(accounts.archived, false)),
  ]);
  const status = statuses.get(id);
  const wa = reminderLink(driver, ledger);
  const attMap = new Map(att.map((a) => [a.day, a]));
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, -13 + i));
  const opening = ledger.lines.find((l) => l.kind === "tunggakan_awal");
  const thisWeek = weekEndOf(today);

  return (
    <div>
      <Flash msg={msg} />
      <div className="page-head">
        <div>
          <p className="small"><Link href="/driver">Driver</Link> /</p>
          <h1>
            {driver.name} {driver.isAdmin && <span className="badge yellow">Admin</span>}
          </h1>
          <div className="row">
            <StatusBadge status={status} />
            <span className="small muted">
              WA: {driver.phone || "belum diisi"} · driver sejak {fmtDate(driver.joinedAt)}
            </span>
          </div>
        </div>
        <div className="row">
          <WaButton href={wa} />
        </div>
      </div>

      <div className="grid grid-4">
        <div className={`card ${ledger.arrears > 0 ? "red" : "green"}`}>
          <div className="stat-label">Tunggakan</div>
          <div className="stat-value">{rupiah(ledger.arrears)}</div>
          <div className="small">Tagihan yang Jumat-nya sudah lewat</div>
        </div>
        <div className="card">
          <div className="stat-label">Belum dibayar total</div>
          <div className="stat-value">{rupiah(ledger.openAmount)}</div>
          <div className="small">Termasuk minggu berjalan</div>
        </div>
        <div className="card">
          <div className="stat-label">Total sudah setor</div>
          <div className="stat-value">{rupiah(ledger.totalPaid)}</div>
          <div className="small">{payments.length} kali bayar</div>
        </div>
        <div className="card yellow">
          <div className="stat-label">Deposit</div>
          <div className="stat-value">{rupiah(ledger.credit)}</div>
          <div className="small">Kelebihan bayar, otomatis dipakai untuk tagihan berikutnya</div>
        </div>
      </div>

      <div className="grid grid-2 section">
        <div className="card" id="bayar">
          <h2>Catat setoran</h2>
          <form action={addTransactionAction} className="stack">
            <input type="hidden" name="type" value="masuk" />
            <input type="hidden" name="driver_id" value={driver.id} />
            <input type="hidden" name="back" value={`/driver/${driver.id}`} />
            <div className="fields">
              <div>
                <label htmlFor="amount">Jumlah</label>
                <input
                  id="amount"
                  name="amount"
                  type="text"
                  inputMode="numeric"
                  defaultValue={ledger.openAmount > 0 ? String(ledger.openAmount) : ""}
                  required
                />
              </div>
              <div>
                <label htmlFor="day">Tanggal</label>
                <input id="day" name="day" type="date" defaultValue={today} max={today} required />
              </div>
              <div>
                <label htmlFor="account_id">Masuk ke</label>
                <select id="account_id" name="account_id" required>
                  {accs.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="description">Catatan</label>
              <input id="description" name="description" type="text" placeholder="Opsional" />
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Setoran dipakai untuk tagihan paling lama dulu. Kelebihan jadi deposit.
            </p>
            <div><button className="btn primary" type="submit">Simpan setoran</button></div>
          </form>
        </div>

        <div className="card">
          <h2>Absen 14 hari terakhir</h2>
          <div className="row" style={{ gap: 6 }}>
            {days.map((d) => {
              const a = attMap.get(d);
              const tone = !a ? "gray" : a.hadOrder || a.filledPoll ? "green" : "red";
              const label = !a ? "?" : a.hadOrder ? "O" : a.filledPoll ? "A" : "–";
              return (
                <Link
                  key={d}
                  href={`/absen?day=${d}`}
                  className={`badge ${tone}`}
                  title={`${fmtDate(d)}: ${!a ? "belum diisi" : a.hadOrder ? "ada order" : a.filledPoll ? "isi absen" : "tidak aktif"}`}
                  style={{ textDecoration: "none", minWidth: 44, textAlign: "center" }}
                >
                  {fmtDate(d, false).split(" ")[0]}
                  <br />
                  {label}
                </Link>
              );
            })}
          </div>
          <p className="small muted">O = ada order, A = isi absen, – = tidak aktif, ? = belum diisi admin.</p>
        </div>
      </div>

      <div className="section">
        <h2>Riwayat tagihan</h2>
        {ledger.lines.length === 0 ? (
          <p className="muted">Belum ada tagihan. Tagihan muncul otomatis begitu driver aktif di suatu minggu.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Minggu</th><th className="num">Tagihan</th><th className="num">Terbayar</th><th className="num">Sisa</th><th>Status</th></tr>
              </thead>
              <tbody>
                {[...ledger.lines].reverse().map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.kind === "tunggakan_awal" ? (
                        <strong>Tunggakan sebelum aplikasi</strong>
                      ) : (
                        <>Jumat {fmtDate(l.weekEnd!)} <span className="small muted">({fmtWeek(l.weekEnd!)})</span></>
                      )}
                    </td>
                    <td className="num">{rupiah(l.amount)}</td>
                    <td className="num">{rupiah(l.paid)}</td>
                    <td className="num">{rupiah(l.remaining)}</td>
                    <td><DueBadge state={l.state} overdue={l.overdue} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-2 section">
        <div className="card">
          <h2>Libur kas</h2>
          <p className="small muted" style={{ marginTop: 0 }}>
            Untuk KKN, PEMA, atau alasan lain. Selama libur, tidak ada tagihan walaupun driver sempat narik.
          </p>
          {driverLeaves.length > 0 && (
            <div className="stack" style={{ marginBottom: 16 }}>
              {driverLeaves.map((l) => {
                const running = l.startWeek <= thisWeek && (l.endWeek === null || l.endWeek >= thisWeek);
                return (
                  <div key={l.id} className="row between" style={{ borderBottom: "2px solid var(--ink)", paddingBottom: 8 }}>
                    <div>
                      <strong>{l.reason}</strong> {running && <span className="badge blue">Berjalan</span>}
                      <div className="small">
                        Minggu Jumat {fmtDate(l.startWeek)} sampai {l.endWeek ? `Jumat ${fmtDate(l.endWeek)}` : "belum ditentukan"}
                      </div>
                    </div>
                    <div className="row">
                      {running && (
                        <form action={endLeaveAction}>
                          <input type="hidden" name="id" value={l.id} />
                          <button className="btn sm yellow" type="submit">Akhiri</button>
                        </form>
                      )}
                      <form action={endLeaveAction}>
                        <input type="hidden" name="id" value={l.id} />
                        <input type="hidden" name="remove" value="1" />
                        <button className="btn sm" type="submit">Hapus</button>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <form action={addLeaveAction} className="stack">
            <input type="hidden" name="driver_id" value={driver.id} />
            <div className="fields">
              <div>
                <label htmlFor="reason">Alasan</label>
                <input id="reason" name="reason" type="text" list="alasan" placeholder="KKN" required />
                <datalist id="alasan">
                  <option value="KKN" />
                  <option value="PEMA" />
                  <option value="PPL / magang" />
                  <option value="Sakit" />
                  <option value="Pulang kampung" />
                </datalist>
              </div>
              <div>
                <label htmlFor="start">Mulai</label>
                <input id="start" name="start" type="date" defaultValue={today} required />
              </div>
              <div>
                <label htmlFor="end">Sampai (boleh kosong)</label>
                <input id="end" name="end" type="date" />
              </div>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Dihitung per minggu kas (Sabtu sampai Jumat). Tanggal mana pun di minggu itu ikut membebaskan minggu itu.
            </p>
            <div><button className="btn primary" type="submit">Catat libur kas</button></div>
          </form>
        </div>

        <div className="card">
          <h2>Data driver</h2>
          <form action={saveDriverAction} className="stack">
            <input type="hidden" name="id" value={driver.id} />
            <div className="fields">
              <div>
                <label htmlFor="e-name">Nama</label>
                <input id="e-name" name="name" type="text" defaultValue={driver.name} required />
              </div>
              <div>
                <label htmlFor="e-phone">No. WhatsApp</label>
                <input id="e-phone" name="phone" type="tel" defaultValue={driver.phone} />
              </div>
              <div>
                <label htmlFor="e-joined">Mulai jadi driver</label>
                <input id="e-joined" name="joined_at" type="date" defaultValue={driver.joinedAt} />
              </div>
            </div>
            <div>
              <label htmlFor="e-notes">Catatan</label>
              <input id="e-notes" name="notes" type="text" defaultValue={driver.notes} />
            </div>
            <label className="check">
              <input type="checkbox" name="is_admin" defaultChecked={driver.isAdmin} /> Admin yang juga narik
            </label>
            <div><button className="btn" type="submit">Simpan perubahan</button></div>
          </form>

          <form action={setOpeningArrearsAction} className="stack section">
            <input type="hidden" name="id" value={driver.id} />
            <div>
              <label htmlFor="opening">Tunggakan sebelum aplikasi dipakai</label>
              <input id="opening" name="amount" type="text" inputMode="numeric" defaultValue={opening ? String(opening.amount) : "0"} />
            </div>
            <div><button className="btn sm" type="submit">Simpan tunggakan awal</button></div>
          </form>

          <form action={archiveDriverAction} className="section">
            <input type="hidden" name="id" value={driver.id} />
            <input type="hidden" name="archived" value={driver.archived ? "0" : "1"} />
            <button className={`btn sm ${driver.archived ? "primary" : "red"}`} type="submit">
              {driver.archived ? "Aktifkan lagi sebagai driver" : "Tandai keluar dari mahago"}
            </button>
            <p className="small muted">Driver yang keluar tidak ditagih lagi. Riwayat dan tunggakannya tetap tersimpan.</p>
          </form>
        </div>
      </div>

      {payments.length > 0 && (
        <div className="section">
          <h2>Riwayat setoran</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Tanggal</th><th>Masuk ke</th><th>Catatan</th><th className="num">Jumlah</th></tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{fmtDate(p.day)}</td>
                    <td>{accs.find((a) => a.id === p.accountId)?.name ?? "-"}</td>
                    <td className="wrap">{p.description || "-"}</td>
                    <td className="num">{rupiah(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
