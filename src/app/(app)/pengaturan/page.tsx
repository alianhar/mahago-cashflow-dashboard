import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  addAdminAction,
  changePasswordAction,
  saveAccountAction,
  saveSettingsAction,
} from "@/app/actions";
import { requireAdmin } from "@/lib/auth";
import { accountBalances, getSetting } from "@/lib/kas";
import { rupiah } from "@/lib/format";
import { Flash } from "@/components/ui";

const KINDS = [
  { v: "tunai", l: "Tunai" },
  { v: "bank", l: "Transfer bank" },
  { v: "ewallet", l: "E-wallet" },
  { v: "qris", l: "QRIS" },
  { v: "lainnya", l: "Lainnya" },
];

export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const [weekly, inactive, balances, admins] = await Promise.all([
    getSetting("weekly_amount"),
    getSetting("inactive_days"),
    accountBalances(),
    db.select().from(schema.admins).orderBy(asc(schema.admins.id)),
  ]);

  return (
    <div>
      <Flash msg={sp.msg} />
      <div className="page-head">
        <div>
          <h1>Pengaturan</h1>
          <p className="muted">Masuk sebagai {me.name} ({me.username})</p>
        </div>
      </div>

      <div className="card yellow section">
        <h2>Mulai dari sini</h2>
        <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
          <li>Isi saldo awal tiap tempat uang di bawah, sesuai uang kas yang ada sekarang.</li>
          <li>Tambahkan driver di halaman Driver. Tunggakan lama bisa diisi saat menambah driver.</li>
          <li>Setiap hari, isi halaman Absen dari polling WA dan data order.</li>
          <li>Setiap Jumat, cek halaman Tagihan lalu catat setoran dari halaman driver.</li>
        </ol>
      </div>

      <div className="section">
        <h2>Tempat uang dan saldo awal</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          Saldo awal adalah uang yang sudah ada sebelum mulai mencatat di aplikasi ini. Saldo sekarang dihitung
          otomatis dari saldo awal ditambah semua transaksi.
        </p>
        <div className="stack">
          {balances.map(({ account: a, balance }) => (
            <form key={a.id} action={saveAccountAction} className="card">
              <input type="hidden" name="id" value={a.id} />
              <div className="fields">
                <div>
                  <label htmlFor={`name-${a.id}`}>Nama</label>
                  <input id={`name-${a.id}`} name="name" defaultValue={a.name} required />
                </div>
                <div>
                  <label htmlFor={`kind-${a.id}`}>Jenis</label>
                  <select id={`kind-${a.id}`} name="kind" defaultValue={a.kind}>
                    {KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor={`ob-${a.id}`}>Saldo awal</label>
                  <input id={`ob-${a.id}`} name="opening_balance" inputMode="numeric" defaultValue={a.openingBalance} />
                </div>
                <div>
                  <label>Saldo sekarang</label>
                  <div className="stat-value" style={{ fontSize: 22 }}>{rupiah(balance)}</div>
                </div>
              </div>
              <div className="row between" style={{ marginTop: 12 }}>
                <label className="check">
                  <input type="checkbox" name="archived" defaultChecked={a.archived} /> Sembunyikan dari pilihan
                </label>
                <button className="btn sm primary" type="submit">Simpan</button>
              </div>
            </form>
          ))}
          <form action={saveAccountAction} className="card">
            <h3 style={{ marginTop: 0 }}>Tambah tempat uang</h3>
            <div className="fields">
              <div>
                <label htmlFor="new-name">Nama</label>
                <input id="new-name" name="name" placeholder="Misal: DANA bendahara" required />
              </div>
              <div>
                <label htmlFor="new-kind">Jenis</label>
                <select id="new-kind" name="kind" defaultValue="ewallet">
                  {KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="new-ob">Saldo awal</label>
                <input id="new-ob" name="opening_balance" inputMode="numeric" defaultValue="0" />
              </div>
            </div>
            <div style={{ marginTop: 12 }}><button className="btn" type="submit">Tambah</button></div>
          </form>
        </div>
      </div>

      <div className="grid grid-2 section">
        <form action={saveSettingsAction} className="card">
          <h2 style={{ marginTop: 0 }}>Aturan kas</h2>
          <div className="stack">
            <div>
              <label htmlFor="weekly_amount">Setoran per minggu</label>
              <input id="weekly_amount" name="weekly_amount" inputMode="numeric" defaultValue={weekly} />
              <p className="small muted">Berlaku untuk tagihan minggu yang belum dibuat. Tagihan lama tidak berubah.</p>
            </div>
            <div>
              <label htmlFor="inactive_days">Dianggap nonaktif setelah (hari berturut-turut)</label>
              <input id="inactive_days" name="inactive_days" type="number" min={1} max={30} defaultValue={inactive} />
              <p className="small muted">Hari tanpa order dan tanpa isi absen. Hari yang belum diisi tidak dihitung.</p>
            </div>
            <div><button className="btn primary" type="submit">Simpan aturan</button></div>
          </div>
        </form>

        <div className="stack">
          <form action={changePasswordAction} className="card">
            <h2 style={{ marginTop: 0 }}>Ganti password</h2>
            <div className="stack">
              <div>
                <label htmlFor="old">Password lama</label>
                <input id="old" name="old" type="password" autoComplete="current-password" required />
              </div>
              <div>
                <label htmlFor="new">Password baru (minimal 8 karakter)</label>
                <input id="new" name="new" type="password" autoComplete="new-password" minLength={8} required />
              </div>
              <div><button className="btn" type="submit">Ganti password</button></div>
            </div>
          </form>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Admin</h2>
            <div className="row" style={{ marginBottom: 12 }}>
              {admins.map((a) => (
                <span key={a.id} className="badge gray">{a.name} · {a.username}</span>
              ))}
            </div>
            <form action={addAdminAction} className="stack">
              <div className="fields">
                <div>
                  <label htmlFor="a-name">Nama</label>
                  <input id="a-name" name="name" required />
                </div>
                <div>
                  <label htmlFor="a-user">Username</label>
                  <input id="a-user" name="username" autoComplete="off" required />
                </div>
                <div>
                  <label htmlFor="a-pass">Password</label>
                  <input id="a-pass" name="password" type="password" autoComplete="new-password" minLength={8} required />
                </div>
              </div>
              <div><button className="btn" type="submit">Tambah admin</button></div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
