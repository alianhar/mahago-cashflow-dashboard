import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { randomBytes } from "crypto";
import { db, schema } from "@/db";

const COOKIE = "kas_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 hari

// Rahasia sesi disimpan di database dan dibuat otomatis,
// jadi tidak perlu mengatur environment variable tambahan di Vercel.
async function getSecret(): Promise<Uint8Array> {
  const fromEnv = process.env.AUTH_SECRET;
  if (fromEnv) return new TextEncoder().encode(fromEnv);
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, "session_secret") });
  if (row) return new TextEncoder().encode(row.value);
  const value = randomBytes(32).toString("hex");
  await db.insert(schema.settings).values({ key: "session_secret", value }).onConflictDoNothing();
  const again = await db.query.settings.findFirst({ where: eq(schema.settings.key, "session_secret") });
  return new TextEncoder().encode(again!.value);
}

export async function startSession(adminId: number) {
  const token = await new SignJWT({ sub: String(adminId) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(await getSecret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export type Admin = typeof schema.admins.$inferSelect;

export async function currentAdmin(): Promise<Admin | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, await getSecret());
    const id = Number(payload.sub);
    if (!id) return null;
    const admin = await db.query.admins.findFirst({ where: eq(schema.admins.id, id) });
    return admin ?? null;
  } catch {
    return null;
  }
}

export async function requireAdmin(): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) {
    const count = await db.$count(schema.admins);
    redirect(count === 0 ? "/setup" : "/login");
  }
  return admin;
}
