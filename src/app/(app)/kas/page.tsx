import Link from "next/link";
import { and, asc, eq, gte, lte, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { addTransactionAction, deleteTransactionAction } from "@/app/actions";
import { accountBalances } from "@/lib/kas";
import { fmtDate, fmtMonth, todayWIB } from "@/lib/dates";
import { rupiah } from "@/lib/format";
import { Flash } from "@/components/ui";

const { transactions, drivers } = schema;

const CATEGORIES_IN = ["Pemasukan lain", "Komisi", "Sponsor"];
const CATEGORIES_OUT = ["Operasional", "Promosi", "Atribut driver", "Server & aplikasi", "Konsumsi", "Lainnya"];

function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

function lastDay(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export default async function KasPage({
  searchParams,
}: {
  searchParams: Promise<{ bulan?: string; akun?: string; msg?: string }>;
}) {
  const sp = await searchParams;
  const today = todayWIB();
  const month = sp.bulan && /^\d{4}-\d{2}$/.test(sp.bulan) ? sp.bulan : today.slice(0, 7);
  const start = `${month}-01`;
  const end = lastDay(month);
  const accFilter = parseInt(sp.akun ?? "", 10) || null;

  const [balances, rows, driverList] = await Promise.all([
    accountBalances(),
    db
      .select()
      .from(transactions)
      .where(
        and(
          gte(transactions.day, start),
          lte(transactions.day, end),
          accFilter ? or(eq(transactions.accountId, accFilter), eq(transactions.toAccountId, accFilter)) : undefined
        )
      )
      .orderBy(asc(transactions.day), asc(transactions.id)),
    db.select().from(drivers).orderBy(asc(drivers.name)),
  ]);

  const accName = new Map(balances.map((b) => [b.account.id, b.account.name]));
  const driverName = new Map(driverList.map((d) => [d.id, d.name]));
  const liveAccounts = balances.filter((b) => !b.account.archived).map((b) => b.account);

  // Saldo awal bulan = saldo sekarang dikurangi efek transaksi setelah awal bulan.
  const after = await db.select().from(transactions).where(gte(transactions.day, start));
  function effect(t: typeof transactions.$inferSelect): number {
    if (accFilter) {
      if (t.type === "masuk" && t.accountId === accFilter) return t.amount;
      if (t.type === "keluar" && t.accountId === accFilter) return -t.amount;
      if (t.type === "pindah") {
        if (t.accountId === accFilter) return -t.amount;
        if (t.toAccountId === accFilter) return t.amount;
      }
      return 0;
    }
    return t.type === "masuk" ? t.amount : t.type === "keluar" ? -t.amount : 0;
  }
  const currentTotal = accFilter
    ? balances.find((b) => b.account.id === accFilter)?.balance ?? 0
    : balances.reduce((s, b) => s + b.balance, 0);
  const openingBalance = currentTotal - after.reduce((s, t) => s + effect(t), 0);

  let running = openingBalance;
  let totalIn = 0;
  let totalOut = 0;
  const byCategory = new Map<string, number>();
  const lines = rows.map((t) => {
    const e = effect(t);
    running += e;
    if (t.type === "masuk") totalIn += t.amount;
    if (t.type === "keluar") {
      totalOut += t.amount;
      byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
    }
    return { t, e, running };
  });

  const q = (o: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const m = o.bulan ?? month;
    if (m) p.set("bulan", m);
    const a = "akun" in o ? o.akun : accFilter ? String(accFilter) : null;
    if (a) p.set("akun", a);
    return `/kas?${p.toString()}`;
  };

  return (
    <div>
      <Flash msg={sp.msg} />
      <div className="page-head">
        <div>
          <h1>Buku kas {fmtMonth(month)}</h1>
          <p className="muted">
            {accFilter ? `Hanya ${accName.get(accFilter)}` : "Semua tempat uang"} · saldo awal bulan {rupiah(openingBalance)}
          </p>
        </div>
        <div className="row">
          <Link className="btn sm" href={q({ bulan: shiftMonth(month, -1) })}>Bulan sebelumnya</Link>
          {month < today.slice(0, 7) && <Link className="btn sm" href={q({ bulan: shiftMonth(month, 1) })}>Bulan berikutnya</Link>}
          <a className="btn primary" href="#tambah">Catat transaksi</a>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 16 }}>
        <Link className={`btn sm ${!accFilter ? "primary" : ""}`} href={q({ akun: null })}>Semua</Link>
        {balances.map((b) => (
          <Link key={b.account.id} className={`btn sm ${accFilter === b.account.id ? "primary" : ""}`} href={q({ akun: String(b.account.id) })}>
            {b.account.name}
          </Link>
        ))}
      </div>

      <div className="grid grid-4">
        <div className="card green">
          <div className="stat-label">Masuk</div>
          <div className="stat-value">{rupiah(totalIn)}</div>
        </div>
        <div className="card red">
          <div className="stat-label">Keluar</div>
          <div className="stat-value">{rupiah(totalOut)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Bersih bulan ini</div>
          <div className="stat-value">{rupiah(totalIn - totalOut)}</div>
        </div>
        <div className="card yellow">
          <div className="stat-label">Saldo akhir</div>
          <div className="stat-value">{rupiah(running)}</div>
        </div>
      </div>

      {byCategory.size > 0 && (
        <div className="card section">
          <h3>Pengeluaran per kategori</h3>
          <div className="stack">
            {[...byCategory.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([cat, amt]) => (
                <div key={cat}>
                  <div className="row between small"><strong>{cat}</strong><span>{rupiah(amt)}</span></div>
                  <div className="progress"><span style={{ width: `${Math.round((amt / totalOut) * 100)}%`, background: "var(--red)" }} /></div>
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="section">
        {lines.length === 0 ? (
          <p className="muted">Belum ada transaksi di bulan ini.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th>Tempat uang</th><th className="num">Masuk</th><th className="num">Keluar</th><th className="num">Saldo</th><th></th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>{fmtDate(start)}</td>
                  <td className="wrap"><strong>Saldo awal bulan</strong></td>
                  <td></td><td></td><td></td><td></td>
                  <td className="num"><strong>{rupiah(openingBalance)}</strong></td>
                  <td></td>
                </tr>
                {lines.map(({ t, e, running }) => (
                  <tr key={t.id}>
                    <td>{fmtDate(t.day)}</td>
                    <td className="wrap">
                      {t.driverId ? (
                        <Link href={`/driver/${t.driverId}`}>Setoran {driverName.get(t.driverId) ?? "driver"}</Link>
                      ) : null}
                      {t.driverId && t.description ? " · " : ""}
                      {t.description || (t.driverId ? "" : "-")}
                    </td>
                    <td><span className="badge gray">{t.category}</span></td>
                    <td className="small">
                      {accName.get(t.accountId)}
                      {t.type === "pindah" && <> ke {accName.get(t.toAccountId!)}</>}
                    </td>
                    <td className="num" style={{ color: "var(--green)" }}>{e > 0 ? rupiah(e) : ""}</td>
                    <td className="num" style={{ color: "#c0392b" }}>{e < 0 ? rupiah(-e) : ""}</td>
                    <td className="num">{rupiah(running)}</td>
                    <td>
                      <form action={deleteTransactionAction}>
                        <input type="hidden" name="id" value={t.id} />
                        <input type="hidden" name="back" value={q({})} />
                        <button className="btn sm" type="submit" title="Hapus transaksi ini">Hapus</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card section" id="tambah">
        <h2>Catat transaksi</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          Setoran driver paling enak dicatat dari halaman driver-nya, supaya langsung terhubung ke tagihan.
        </p>
        <form action={addTransactionAction} className="stack">
          <input type="hidden" name="back" value={q({})} />
          <div className="fields">
            <div>
              <label htmlFor="type">Jenis</label>
              <select id="type" name="type" defaultValue="keluar">
                <option value="keluar">Uang keluar</option>
                <option value="masuk">Uang masuk</option>
                <option value="pindah">Pindah saldo (misal tunai disetor ke rekening)</option>
              </select>
            </div>
            <div>
              <label htmlFor="day">Tanggal</label>
              <input id="day" name="day" type="date" defaultValue={today} max={today} required />
            </div>
            <div>
              <label htmlFor="amount">Jumlah</label>
              <input id="amount" name="amount" type="text" inputMode="numeric" placeholder="50000" required />
            </div>
          </div>
          <div className="fields">
            <div>
              <label htmlFor="account_id">Tempat uang</label>
              <select id="account_id" name="account_id" required>
                {liveAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="to_account_id">Tujuan (khusus pindah saldo)</label>
              <select id="to_account_id" name="to_account_id" defaultValue="">
                <option value="">-</option>
                {liveAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="category">Kategori</label>
              <input id="category" name="category" type="text" list="kategori" placeholder="Operasional" />
              <datalist id="kategori">
                {[...CATEGORIES_OUT, ...CATEGORIES_IN].map((c) => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div>
              <label htmlFor="driver_id">Setoran dari driver (opsional)</label>
              <select id="driver_id" name="driver_id" defaultValue="">
                <option value="">Bukan setoran driver</option>
                {driverList.filter((d) => !d.archived).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="description">Keterangan</label>
            <input id="description" name="description" type="text" placeholder="Misal: perpanjang server, cetak stiker" />
          </div>
          <div><button className="btn primary" type="submit">Simpan transaksi</button></div>
        </form>
      </div>
    </div>
  );
}
