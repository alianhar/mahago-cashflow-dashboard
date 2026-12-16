import Link from "next/link";
import { and, eq, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { saveAttendanceAction } from "@/app/actions";
import { leaveCovers } from "@/lib/kas";
import { addDays, fmtDay, isValidDate, todayWIB, weekEndOf } from "@/lib/dates";
import { Flash } from "@/components/ui";

const { drivers, attendance, leaves } = schema;

export default async function AbsenPage({ searchParams }: { searchParams: Promise<{ day?: string; msg?: string }> }) {
  const sp = await searchParams;
  const today = todayWIB();
  const day = isValidDate(sp.day) && sp.day <= today ? sp.day : today;

  const [list, rows, lv] = await Promise.all([
    db
      .select()
      .from(drivers)
      .where(and(eq(drivers.archived, false), lte(drivers.joinedAt, day)))
      .orderBy(drivers.name),
    db.select().from(attendance).where(eq(attendance.day, day)),
    db.select().from(leaves),
  ]);
  const byDriver = new Map(rows.map((r) => [r.driverId, r]));
  const week = weekEndOf(day);
  const filled = list.filter((d) => byDriver.has(d.id)).length;

  return (
    <div>
      <Flash msg={sp.msg} />
      <div className="page-head">
        <div>
          <h1>Absen harian</h1>
          <p className="muted">
            Centang driver yang hari itu ada order atau mengisi polling absen di grup WA.
          </p>
        </div>
        <div className="row">
          <Link className="btn sm" href={`/absen?day=${addDays(day, -1)}`}>Hari sebelumnya</Link>
          {day < today && <Link className="btn sm" href={`/absen?day=${addDays(day, 1)}`}>Hari berikutnya</Link>}
          <form className="row" action="/absen">
            <input type="date" name="day" defaultValue={day} max={today} style={{ width: 170 }} />
            <button className="btn sm" type="submit">Buka</button>
          </form>
        </div>
      </div>

      <div className="card yellow" style={{ marginBottom: 16 }}>
        <strong>{fmtDay(day)}</strong> · sudah diisi {filled} dari {list.length} driver.
        <div className="small">
          Simpan sekali untuk semua driver. Driver yang tidak dicentang dua-duanya dicatat tidak aktif hari ini.
          3 hari berturut-turut tidak aktif berarti nonaktif.
        </div>
      </div>

      {list.length === 0 ? (
        <p className="muted">
          Belum ada driver. <Link href="/driver">Tambah driver</Link> dulu.
        </p>
      ) : (
        <form action={saveAttendanceAction}>
          <input type="hidden" name="day" value={day} />
          <div className="table-wrap">
            <table className="absen-table">
              <thead>
                <tr>
                  <th>Driver</th>
                  <th>Ada order</th>
                  <th>Isi absen WA</th>
                </tr>
              </thead>
              <tbody>
                {list.map((d) => {
                  const r = byDriver.get(d.id);
                  const onLeave = lv.some((l) => l.driverId === d.id && leaveCovers(l, week));
                  const off = r && !r.hadOrder && !r.filledPoll;
                  return (
                    <tr key={d.id} className={`absen-row ${off ? "off" : ""}`}>
                      <td>
                        <input type="hidden" name="driver" value={d.id} />
                        <strong>{d.name}</strong>
                        {(!r || onLeave) && (
                          <div className="absen-tags">
                            {!r && <span className="badge gray">Belum diisi</span>}
                            {onLeave && <span className="badge blue">Libur kas</span>}
                          </div>
                        )}
                      </td>
                      <td>
                        <label className="check">
                          <input type="checkbox" name={`order_${d.id}`} defaultChecked={r?.hadOrder ?? false} /> Order
                        </label>
                      </td>
                      <td>
                        <label className="check">
                          <input type="checkbox" name={`poll_${d.id}`} defaultChecked={r?.filledPoll ?? false} /> Absen
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="row save-bar">
            <button className="btn primary" type="submit">Simpan absen {fmtDay(day)}</button>
          </div>
        </form>
      )}
    </div>
  );
}
