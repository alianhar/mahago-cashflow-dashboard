export function rupiah(n: number): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}Rp${Math.abs(Math.round(n)).toLocaleString("id-ID")}`;
}

/** Ubah input "7.000", "7000", "Rp 7.000" jadi angka bulat. */
export function parseRupiah(v: FormDataEntryValue | null): number {
  const s = String(v ?? "").replace(/[^\d-]/g, "");
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : 0;
}

/** Nomor 08xx / +62 8xx / 8xx jadi 628xx untuk link wa.me. */
export function normalizePhone(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return d;
}

export function waLink(phone: string, text: string): string | null {
  const p = normalizePhone(phone);
  if (p.length < 9) return null;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}
