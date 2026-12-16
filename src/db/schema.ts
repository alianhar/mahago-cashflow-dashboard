import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  date,
  timestamp,
  primaryKey,
  uniqueIndex,
  index,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Admin yang bisa login.
export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Pengaturan sederhana: nominal setoran, rahasia sesi, dll.
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const drivers = pgTable("drivers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  isAdmin: boolean("is_admin").notNull().default(false),
  notes: text("notes").notNull().default(""),
  // Driver yang sudah keluar disembunyikan dan tidak ditagih lagi.
  archived: boolean("archived").notNull().default(false),
  joinedAt: date("joined_at").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Absen harian. Baris ada = hari itu sudah diisi admin.
export const attendance = pgTable(
  "attendance",
  {
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    hadOrder: boolean("had_order").notNull().default(false),
    filledPoll: boolean("filled_poll").notNull().default(false),
    updatedBy: integer("updated_by").references(() => admins.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.driverId, t.day] }), index("attendance_day_idx").on(t.day)]
);

// Libur kas (KKN, PEMA, dll). Minggu dicatat dengan tanggal Jumat-nya.
export const leaves = pgTable("leaves", {
  id: serial("id").primaryKey(),
  driverId: integer("driver_id")
    .notNull()
    .references(() => drivers.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  startWeek: date("start_week").notNull(),
  endWeek: date("end_week"),
  createdBy: integer("created_by").references(() => admins.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Tagihan. kind "mingguan" dibuat otomatis, "tunggakan_awal" diisi admin saat mulai.
export const dues = pgTable(
  "dues",
  {
    id: serial("id").primaryKey(),
    driverId: integer("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    weekEnd: date("week_end"),
    amount: integer("amount").notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("dues_driver_week_uq")
      .on(t.driverId, t.weekEnd)
      .where(sql`${t.kind} = 'mingguan'`),
  ]
);

// Tempat uang: kas tunai, rekening, e-wallet, QRIS.
export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  openingBalance: integer("opening_balance").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
});

// Buku kas. type: masuk | keluar | pindah.
export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    day: date("day").notNull(),
    type: text("type").notNull(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id),
    toAccountId: integer("to_account_id").references(() => accounts.id),
    category: text("category").notNull(),
    amount: integer("amount").notNull(),
    description: text("description").notNull().default(""),
    driverId: integer("driver_id").references(() => drivers.id, { onDelete: "set null" }),
    createdBy: integer("created_by").references(() => admins.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("transactions_day_idx").on(t.day), index("transactions_driver_idx").on(t.driverId)]
);

// Jejak perubahan: siapa mengubah apa.
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  adminId: integer("admin_id").references(() => admins.id),
  action: text("action").notNull(),
  detail: jsonb("detail"),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
});
