import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { saveDriverAction } from "@/app/actions";
import { allLedgers, reminderLink, statusesFor, syncRecentWeeks } from "@/lib/kas";
import { todayWIB } from "@/lib/dates";
import { rupiah } from "@/lib/format";
import { Flash, StatusBadge, WaButton } from "@/components/ui";

export default async function DriverListPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; tampil?: string }>;
}) {
  const sp = await searchParams;
  await syncRecentWeeks();
  const showAll = sp.tampil === "semua";
  const all = await db.select().from(schema.drivers).orderBy(asc(schema.drivers.name));
  const list = showAll ? all : all.filter((d) => !d.archived);
  const [ledgers, statuses] = await Promise.all([allLedgers(), statusesFor(list)]);

  return (
    <div>
      <Flash msg={sp.msg} />
      <div className="page-head">
        <div>
          <h1>Driver</h1>
          <p className="muted">{all.filter((d) => !d.archived).length} driver terdaftar</p>
        </div>
        <div className="row">
          <Link className="btn sm" href={showAll ? "/driver" : "/driver?tampil=semua"}>
            {showAll ? "Sembunyikan yang keluar" : "Tampilkan yang keluar"}
          </Link>
          <a className="btn primary" href="#tambah">Tambah driver</a>
        </div>
      </div>

      {list.length === 0 ? (
        <p className="muted">Belum ada driver.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nama</th>
                <th>Status</th>
                <th>No. WA</th>
                <th className="num">Tunggakan</th>
                <th className="num">Deposit</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((d) => {
                const l = ledgers.get(d.id);
                return (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/driver/${d.id}`}><strong>{d.name}</strong></Link>
                      {d.isAdmin && <> <span className="badge yellow">Admin</span></>}
                    </td>
                    <td><StatusBadge status={statuses.get(d.id)} /></td>
                    <td>{d.phone || <span className="muted">belum diisi</span>}</td>
                    <td className="num">
                      {l && l.arrears > 0 ? <strong style={{ color: "#c0392b" }}>{rupiah(l.arrears)}</strong> : "Rp0"}
                    </td>
                    <td className="num">{l && l.credit > 0 ? rupiah(l.credit) : "-"}</td>
                    <td>
                      <div className="row">
                        <Link className="btn sm" href={`/driver/${d.id}`}>Detail</Link>
                        {l && l.arrears > 0 && <WaButton href={reminderLink(d, l)} label="WA" />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="card section" id="tambah">
        <h2>Tambah driver</h2>
        <form action={saveDriverAction} className="stack">
          <div className="fields">
            <div>
              <label htmlFor="name">Nama</label>
              <input id="name" name="name" type="text" required />
            </div>
            <div>
              <label htmlFor="phone">No. WhatsApp</label>
              <input id="phone" name="phone" type="tel" placeholder="08xxxxxxxxxx" />
            </div>
            <div>
              <label htmlFor="joined_at">Mulai jadi driver</label>
              <input id="joined_at" name="joined_at" type="date" defaultValue={todayWIB()} />
            </div>
            <div>
              <label htmlFor="opening_arrears">Tunggakan lama (kalau ada)</label>
              <input id="opening_arrears" name="opening_arrears" type="text" inputMode="numeric" placeholder="0" />
            </div>
          </div>
          <div>
            <label htmlFor="notes">Catatan</label>
            <input id="notes" name="notes" type="text" placeholder="Opsional" />
          </div>
          <label className="check">
            <input type="checkbox" name="is_admin" /> Admin yang juga narik (tetap ditagih)
          </label>
          <div>
            <button className="btn primary" type="submit">Simpan driver</button>
          </div>
        </form>
      </div>
    </div>
  );
}
