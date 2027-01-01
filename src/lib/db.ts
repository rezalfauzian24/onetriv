import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SEED_PARTNERS, SEED_TRIPS, SEED_USERS } from "./seed-data";
import {
  AgentLogRecord,
  AgentLogStatus,
  AgentRecommendation,
  BookingRecord,
  Partner,
  PartnerApprovalStatus,
  Schedule,
  Trip,
  User,
} from "./types";

function resolveWritableDataDir(): string {
  // On Vercel / AWS Lambda serverless (/var/task is read-only EROFS), use os.tmpdir() (/tmp)
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const tmpDir = path.join(os.tmpdir(), "onetriv-data");
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    return tmpDir;
  }

  const localDir = path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    const fallbackTmp = path.join(os.tmpdir(), "onetriv-data");
    if (!fs.existsSync(fallbackTmp)) {
      fs.mkdirSync(fallbackTmp, { recursive: true });
    }
    return fallbackTmp;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __oneTrivDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __oneTrivMigratedV2: boolean | undefined;
  // eslint-disable-next-line no-var
  var __oneTrivMigrated38Prov: boolean | undefined;
  // eslint-disable-next-line no-var
  var __oneTrivLastScheduleRollDate: string | undefined;
}

function addDaysISO(base: Date, days: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function ensureUpcomingSchedules(db: DatabaseSync) {
  const now = new Date();
  const todayIso = addDaysISO(now, 0);
  if (global.__oneTrivLastScheduleRollDate === todayIso) {
    return;
  }

  const pastRow = db
    .prepare("SELECT COUNT(*) as cnt FROM schedules WHERE start_date < ?")
    .get(todayIso) as { cnt: number } | undefined;

  if (pastRow && pastRow.cnt > 0) {
    db.exec("BEGIN");
    try {
      const updateSched = db.prepare(
        "UPDATE schedules SET start_date = ?, end_date = ? WHERE id = ? AND start_date < ?"
      );
      for (const t of SEED_TRIPS) {
        t.schedule_offsets.forEach((sc, idx) => {
          const schedId = `sch-${t.id}-${idx + 1}`;
          const newStart = addDaysISO(now, sc.days_from_now);
          const newEnd = addDaysISO(
            now,
            sc.days_from_now + Math.max(0, t.duration_days - 1)
          );
          updateSched.run(newStart, newEnd, schedId, todayIso);
        });
      }
      db.exec("COMMIT");
    } catch {
      db.exec("ROLLBACK");
    }
  }

  global.__oneTrivLastScheduleRollDate = todayIso;
}

export function getDb(): DatabaseSync {
  if (global.__oneTrivDb) {
    if (!global.__oneTrivMigratedV2) {
      migrateAuthAndPartnerApproval(global.__oneTrivDb);
      global.__oneTrivMigratedV2 = true;
    }
    if (!global.__oneTrivMigrated38Prov) {
      syncAllProvinceSeedData(global.__oneTrivDb);
      global.__oneTrivMigrated38Prov = true;
    }
    ensureUpcomingSchedules(global.__oneTrivDb);
    return global.__oneTrivDb;
  }

  const dataDir = resolveWritableDataDir();
  const dbPath = path.join(dataDir, "onetriv.sqlite");

  const db = new DatabaseSync(dbPath);
  try {
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    db.exec("PRAGMA journal_mode = MEMORY;");
  }
  db.exec("PRAGMA foreign_keys = ON;");

  initializeSchema(db);
  migrateAuthAndPartnerApproval(db);
  seedIfEmpty(db);
  syncAllProvinceSeedData(db);
  ensureUpcomingSchedules(db);

  global.__oneTrivDb = db;
  global.__oneTrivMigratedV2 = true;
  global.__oneTrivMigrated38Prov = true;
  return db;
}

function initializeSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL DEFAULT 'demo123',
      role TEXT NOT NULL,
      partner_id TEXT,
      avatar_url TEXT NOT NULL DEFAULT 'OT',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS partners (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      city TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.9,
      verified INTEGER NOT NULL DEFAULT 0,
      approval_status TEXT NOT NULL DEFAULT 'PENDING',
      contact_whatsapp TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      partner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      destination TEXT NOT NULL,
      island_region TEXT NOT NULL,
      province TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      duration_nights INTEGER NOT NULL,
      price_per_pax INTEGER NOT NULL,
      service_fee_per_pax INTEGER NOT NULL DEFAULT 35000,
      category TEXT NOT NULL,
      activities_json TEXT NOT NULL,
      includes_json TEXT NOT NULL,
      itinerary_json TEXT NOT NULL,
      meeting_point TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      hero_image TEXT NOT NULL,
      gallery_json TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.9,
      review_count INTEGER NOT NULL DEFAULT 0,
      featured INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (partner_id) REFERENCES partners(id)
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      quota_total INTEGER NOT NULL,
      quota_booked INTEGER NOT NULL DEFAULT 0,
      quota_held INTEGER NOT NULL DEFAULT 0,
      price_override INTEGER,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at TEXT NOT NULL,
      FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_goal TEXT NOT NULL,
      parsed_constraints_json TEXT NOT NULL,
      task_plan_json TEXT NOT NULL,
      tool_calls_json TEXT NOT NULL,
      assistant_message TEXT NOT NULL,
      clarification_questions_json TEXT NOT NULL DEFAULT '[]',
      relaxation_suggestions_json TEXT NOT NULL DEFAULT '[]',
      recommendation_json TEXT,
      offer_token TEXT UNIQUE,
      status TEXT NOT NULL,
      engine_mode TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      booking_code TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      partner_id TEXT NOT NULL,
      trip_id TEXT NOT NULL,
      schedule_id TEXT NOT NULL,
      agent_log_id TEXT,
      offer_token TEXT,
      pax_count INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      service_fee_total INTEGER NOT NULL,
      total_price INTEGER NOT NULL,
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      notes TEXT,
      booking_status TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      payment_method TEXT,
      midtrans_order_id TEXT UNIQUE NOT NULL,
      midtrans_snap_token TEXT NOT NULL,
      hold_expires_at TEXT,
      weather_snapshot_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (partner_id) REFERENCES partners(id),
      FOREIGN KEY (trip_id) REFERENCES trips(id),
      FOREIGN KEY (schedule_id) REFERENCES schedules(id)
    );

    CREATE TABLE IF NOT EXISTS saved_trips (
      user_id TEXT NOT NULL,
      trip_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, trip_id)
    );
  `);
}

function migrateAuthAndPartnerApproval(db: DatabaseSync) {
  const userCols = db.prepare("PRAGMA table_info(users)").all() as {
    name: string;
  }[];
  if (!userCols.some((c) => c.name === "password")) {
    db.exec("ALTER TABLE users ADD COLUMN password TEXT NOT NULL DEFAULT 'demo123';");
    db.prepare("UPDATE users SET password = 'admin123' WHERE role = 'ADMIN'").run();
  }

  const partnerCols = db.prepare("PRAGMA table_info(partners)").all() as {
    name: string;
  }[];
  if (!partnerCols.some((c) => c.name === "approval_status")) {
    db.exec(
      "ALTER TABLE partners ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'APPROVED';"
    );
  }

  // Pastikan contoh pengajuan mitra berstatus PENDING tersedia jika database sudah terlanjur dibuat sebelumnya
  const hasTrips = (
    db.prepare("SELECT COUNT(*) as cnt FROM trips").get() as { cnt: number }
  ).cnt;
  if (hasTrips > 0) {
    const nowIso = new Date().toISOString();
    const pendingPartner = SEED_PARTNERS.find((p) => p.id === "prt-pending-1");
    const pendingUser = SEED_USERS.find((u) => u.id === "usr-partner-pending-1");
    if (pendingPartner) {
      const existsP = db
        .prepare("SELECT id FROM partners WHERE id = ?")
        .get(pendingPartner.id);
      if (!existsP) {
        db.prepare(`
          INSERT INTO partners (id, name, slug, city, rating, verified, approval_status, contact_whatsapp, description, created_at)
          VALUES (?, ?, ?, ?, ?, 0, 'PENDING', ?, ?, ?)
        `).run(
          pendingPartner.id,
          pendingPartner.name,
          pendingPartner.slug,
          pendingPartner.city,
          pendingPartner.rating,
          pendingPartner.contact_whatsapp,
          pendingPartner.description,
          nowIso
        );
      }
    }
    if (pendingUser) {
      const existsU = db
        .prepare("SELECT id FROM users WHERE id = ?")
        .get(pendingUser.id);
      if (!existsU) {
        db.prepare(`
          INSERT INTO users (id, name, email, password, role, partner_id, avatar_url, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          pendingUser.id,
          pendingUser.name,
          pendingUser.email,
          pendingUser.password || "demo123",
          pendingUser.role,
          pendingUser.partner_id,
          pendingUser.avatar_url,
          nowIso
        );
      }
    }
  }
}

function syncAllProvinceSeedData(db: DatabaseSync) {
  const now = new Date();
  const nowIso = now.toISOString();

  db.exec("BEGIN");
  try {
    const upsertPartner = db.prepare(`
      INSERT OR IGNORE INTO partners (
        id, name, slug, city, rating, verified, approval_status, contact_whatsapp, description, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of SEED_PARTNERS) {
      upsertPartner.run(
        p.id,
        p.name,
        p.slug,
        p.city,
        p.rating,
        p.verified ? 1 : 0,
        p.approval_status,
        p.contact_whatsapp,
        p.description,
        nowIso
      );
    }

    const checkTrip = db.prepare("SELECT id FROM trips WHERE id = ?");
    const updateRegion = db.prepare(
      "UPDATE trips SET island_region = ?, province = ? WHERE id = ?"
    );
    const insertTrip = db.prepare(`
      INSERT INTO trips (
        id, partner_id, title, slug, destination, island_region, province,
        duration_days, duration_nights, price_per_pax, service_fee_per_pax,
        category, activities_json, includes_json, itinerary_json, meeting_point,
        latitude, longitude, hero_image, gallery_json, rating, review_count,
        featured, active, description, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertSchedule = db.prepare(`
      INSERT OR IGNORE INTO schedules (
        id, trip_id, start_date, end_date, quota_total, quota_booked, quota_held, price_override, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'OPEN', ?)
    `);

    for (const t of SEED_TRIPS) {
      const exists = checkTrip.get(t.id);
      if (exists) {
        updateRegion.run(t.island_region, t.province, t.id);
        continue;
      }

      insertTrip.run(
        t.id,
        t.partner_id,
        t.title,
        t.slug,
        t.destination,
        t.island_region,
        t.province,
        t.duration_days,
        t.duration_nights,
        t.price_per_pax,
        t.service_fee_per_pax,
        t.category,
        JSON.stringify(t.activities),
        JSON.stringify(t.includes),
        JSON.stringify(t.itinerary),
        t.meeting_point,
        t.latitude,
        t.longitude,
        t.hero_image,
        JSON.stringify(t.gallery),
        t.rating,
        t.review_count,
        t.featured ? 1 : 0,
        t.active ? 1 : 0,
        t.description,
        nowIso
      );

      t.schedule_offsets.forEach((sc, idx) => {
        const startDate = addDaysISO(now, sc.days_from_now);
        const endDate = addDaysISO(
          now,
          sc.days_from_now + Math.max(0, t.duration_days - 1)
        );
        insertSchedule.run(
          `sch-${t.id}-${idx + 1}`,
          t.id,
          startDate,
          endDate,
          sc.quota_total,
          sc.quota_booked,
          sc.price_override ?? null,
          nowIso
        );
      });
    }

    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
  }
}

function seedIfEmpty(db: DatabaseSync) {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM trips").get() as {
    cnt: number;
  };
  if (row && row.cnt > 0) return;

  const now = new Date();
  const nowIso = now.toISOString();

  db.exec("BEGIN");
  try {
    const insertPartner = db.prepare(`
      INSERT INTO partners (id, name, slug, city, rating, verified, approval_status, contact_whatsapp, description, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of SEED_PARTNERS) {
      insertPartner.run(
        p.id,
        p.name,
        p.slug,
        p.city,
        p.rating,
        p.verified ? 1 : 0,
        p.approval_status,
        p.contact_whatsapp,
        p.description,
        nowIso
      );
    }

    const insertUser = db.prepare(`
      INSERT INTO users (id, name, email, password, role, partner_id, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const u of SEED_USERS) {
      insertUser.run(
        u.id,
        u.name,
        u.email,
        u.password || "demo123",
        u.role,
        u.partner_id,
        u.avatar_url,
        nowIso
      );
    }

    const insertTrip = db.prepare(`
      INSERT INTO trips (
        id, partner_id, title, slug, destination, island_region, province,
        duration_days, duration_nights, price_per_pax, service_fee_per_pax,
        category, activities_json, includes_json, itinerary_json, meeting_point,
        latitude, longitude, hero_image, gallery_json, rating, review_count,
        featured, active, description, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertSchedule = db.prepare(`
      INSERT INTO schedules (
        id, trip_id, start_date, end_date, quota_total, quota_booked, quota_held, price_override, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'OPEN', ?)
    `);

    let firstPenidaScheduleId = "";
    let firstPenidaStart = "";

    for (const t of SEED_TRIPS) {
      insertTrip.run(
        t.id,
        t.partner_id,
        t.title,
        t.slug,
        t.destination,
        t.island_region,
        t.province,
        t.duration_days,
        t.duration_nights,
        t.price_per_pax,
        t.service_fee_per_pax,
        t.category,
        JSON.stringify(t.activities),
        JSON.stringify(t.includes),
        JSON.stringify(t.itinerary),
        t.meeting_point,
        t.latitude,
        t.longitude,
        t.hero_image,
        JSON.stringify(t.gallery),
        t.rating,
        t.review_count,
        t.featured ? 1 : 0,
        t.active ? 1 : 0,
        t.description,
        nowIso
      );

      t.schedule_offsets.forEach((sc, idx) => {
        const startDate = addDaysISO(now, sc.days_from_now);
        const endDate = addDaysISO(
          now,
          sc.days_from_now + Math.max(0, t.duration_days - 1)
        );
        const schId = `sch-${t.id}-${idx + 1}`;
        insertSchedule.run(
          schId,
          t.id,
          startDate,
          endDate,
          sc.quota_total,
          sc.quota_booked,
          sc.price_override ?? null,
          nowIso
        );
        if (t.id === "trp-penida-day-1d" && idx === 1) {
          firstPenidaScheduleId = schId;
          firstPenidaStart = startDate;
        }
      });
    }

    if (firstPenidaScheduleId) {
      db.prepare(`
        INSERT INTO bookings (
          id, booking_code, user_id, partner_id, trip_id, schedule_id,
          agent_log_id, offer_token, pax_count, unit_price, service_fee_total, total_price,
          contact_name, contact_phone, notes, booking_status, payment_status,
          payment_method, midtrans_order_id, midtrans_snap_token, hold_expires_at,
          weather_snapshot_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
      `).run(
        "bkg-seed-1",
        "OT-2026-8812",
        "usr-traveler-1",
        "prt-bali-1",
        "trp-penida-day-1d",
        firstPenidaScheduleId,
        2,
        675000,
        50000,
        1400000,
        "Rezal Fauzian",
        "0812-8877-2026",
        `Keberangkatan terjadwal ${firstPenidaStart}`,
        "CONFIRMED",
        "PAID_SANDBOX",
        "QRIS Midtrans Sandbox",
        "MID-OT-SEED-8812",
        "SNAP-SEED-8812",
        nowIso,
        nowIso
      );
    }

    db.prepare(`
      INSERT INTO bookings (
        id, booking_code, user_id, partner_id, trip_id, schedule_id,
        agent_log_id, offer_token, pax_count, unit_price, service_fee_total, total_price,
        contact_name, contact_phone, notes, booking_status, payment_status,
        payment_method, midtrans_order_id, midtrans_snap_token, hold_expires_at,
        weather_snapshot_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
    `).run(
      "bkg-seed-2",
      "OT-2026-8904",
      "usr-traveler-1",
      "prt-bajo-1",
      "trp-bajo-phinisi-3d2n",
      "sch-trp-bajo-phinisi-3d2n-2",
      2,
      2650000,
      70000,
      5370000,
      "Siti Rahmawati",
      "0813-7711-9021",
      "Request ukuran fin snorkeling 39 dan 42",
      "WAITING_PARTNER_CONFIRMATION",
      "PAID_SANDBOX",
      "BCA Virtual Account (Sandbox)",
      "MID-OT-SEED-8904",
      "SNAP-SEED-8904",
      nowIso,
      nowIso
    );

    const insertSaved = db.prepare(
      "INSERT INTO saved_trips (user_id, trip_id, created_at) VALUES (?, ?, ?)"
    );
    insertSaved.run("usr-traveler-1", "trp-bali-serenity-3d2n", nowIso);
    insertSaved.run("usr-traveler-1", "trp-bajo-phinisi-3d2n", nowIso);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function mapUserWithPartnerRow(r: Record<string, unknown>): User {
  return {
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    role: String(r.role) as User["role"],
    partner_id: r.partner_id ? String(r.partner_id) : null,
    partner_name: r.partner_name ? String(r.partner_name) : null,
    partner_city: r.partner_city ? String(r.partner_city) : null,
    partner_whatsapp: r.partner_whatsapp ? String(r.partner_whatsapp) : null,
    partner_approval_status: r.partner_approval_status
      ? (String(r.partner_approval_status) as PartnerApprovalStatus)
      : null,
    avatar_url: String(r.avatar_url || "OT"),
  };
}

export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.*,
        p.name as partner_name,
        p.city as partner_city,
        p.contact_whatsapp as partner_whatsapp,
        p.approval_status as partner_approval_status
       FROM users u
       LEFT JOIN partners p ON p.id = u.partner_id
       WHERE u.id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;
  return row ? mapUserWithPartnerRow(row) : null;
}

export function listAllUsers(): User[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT u.*,
        p.name as partner_name,
        p.city as partner_city,
        p.contact_whatsapp as partner_whatsapp,
        p.approval_status as partner_approval_status
       FROM users u
       LEFT JOIN partners p ON p.id = u.partner_id
       ORDER BY u.created_at ASC`
    )
    .all() as Record<string, unknown>[];
  return rows.map(mapUserWithPartnerRow);
}

export function authenticateUser(
  email: string,
  password: string
): User | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.*,
        p.name as partner_name,
        p.city as partner_city,
        p.contact_whatsapp as partner_whatsapp,
        p.approval_status as partner_approval_status
       FROM users u
       LEFT JOIN partners p ON p.id = u.partner_id
       WHERE LOWER(u.email) = LOWER(?) AND u.password = ?`
    )
    .get(email.trim(), password) as Record<string, unknown> | undefined;
  return row ? mapUserWithPartnerRow(row) : null;
}

export function registerTraveler(input: {
  name: string;
  email: string;
  password: string;
}): User {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)")
    .get(input.email.trim());
  if (existing) {
    throw new Error("Email sudah terdaftar. Silakan langsung masuk.");
  }

  const userId = `usr-trv-${crypto.randomBytes(4).toString("hex")}`;
  const initials = input.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, name, email, password, role, partner_id, avatar_url, created_at)
     VALUES (?, ?, ?, ?, 'TRAVELER', NULL, ?, ?)`
  ).run(
    userId,
    input.name.trim(),
    input.email.trim().toLowerCase(),
    input.password,
    initials || "TR",
    nowIso
  );

  return getUserById(userId)!;
}

export function registerPartnerApplication(input: {
  ownerName: string;
  email: string;
  password: string;
  businessName: string;
  city: string;
  whatsapp: string;
  description?: string;
}): User {
  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)")
    .get(input.email.trim());
  if (existing) {
    throw new Error("Email sudah terdaftar. Silakan masuk untuk mengecek status.");
  }

  const partnerId = `prt-${crypto.randomBytes(4).toString("hex")}`;
  const userId = `usr-prt-${crypto.randomBytes(4).toString("hex")}`;
  const slug = `${input.businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}-${crypto.randomBytes(2).toString("hex")}`;
  const initials = input.ownerName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");
  const nowIso = new Date().toISOString();

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO partners (
        id, name, slug, city, rating, verified, approval_status, contact_whatsapp, description, created_at
      ) VALUES (?, ?, ?, ?, 4.80, 0, 'PENDING', ?, ?, ?)`
    ).run(
      partnerId,
      input.businessName.trim(),
      slug,
      input.city.trim(),
      input.whatsapp.trim(),
      input.description?.trim() ||
        `Operator open trip UMKM ${input.businessName.trim()} (${input.city.trim()}).`,
      nowIso
    );

    db.prepare(
      `INSERT INTO users (id, name, email, password, role, partner_id, avatar_url, created_at)
       VALUES (?, ?, ?, ?, 'PARTNER', ?, ?, ?)`
    ).run(
      userId,
      input.ownerName.trim(),
      input.email.trim().toLowerCase(),
      input.password,
      partnerId,
      initials || "MT",
      nowIso
    );

    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }

  return getUserById(userId)!;
}

export function listAllPartners(): Partner[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT p.*,
        u.name as owner_name,
        u.email as owner_email
       FROM partners p
       LEFT JOIN users u ON u.partner_id = p.id
       ORDER BY
         CASE p.approval_status
           WHEN 'PENDING' THEN 0
           WHEN 'APPROVED' THEN 1
           ELSE 2
         END,
         p.created_at DESC`
    )
    .all() as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    city: String(r.city),
    rating: Number(r.rating),
    verified: Boolean(r.verified),
    approval_status: String(
      r.approval_status || "APPROVED"
    ) as PartnerApprovalStatus,
    owner_name: r.owner_name ? String(r.owner_name) : undefined,
    owner_email: r.owner_email ? String(r.owner_email) : undefined,
    contact_whatsapp: String(r.contact_whatsapp),
    description: String(r.description),
    created_at: r.created_at ? String(r.created_at) : undefined,
  }));
}

export function updatePartnerApprovalStatus(
  partnerId: string,
  status: "APPROVED" | "REJECTED"
): Partner | null {
  const db = getDb();
  const verified = status === "APPROVED" ? 1 : 0;
  db.prepare(
    "UPDATE partners SET approval_status = ?, verified = ? WHERE id = ?"
  ).run(status, verified, partnerId);
  return listAllPartners().find((p) => p.id === partnerId) || null;
}

export function releaseExpiredHolds() {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const expired = db
    .prepare(
      `SELECT id, schedule_id, pax_count FROM bookings
       WHERE booking_status = 'SLOT_HELD' AND hold_expires_at IS NOT NULL AND hold_expires_at < ?`
    )
    .all(nowIso) as { id: string; schedule_id: string; pax_count: number }[];

  if (expired.length === 0) return;

  db.exec("BEGIN");
  try {
    for (const b of expired) {
      db.prepare(
        `UPDATE bookings SET booking_status = 'EXPIRED', updated_at = ? WHERE id = ?`
      ).run(nowIso, b.id);
      db.prepare(
        `UPDATE schedules SET quota_held = MAX(0, quota_held - ?) WHERE id = ?`
      ).run(b.pax_count, b.schedule_id);
    }
    db.exec("COMMIT");
  } catch {
    db.exec("ROLLBACK");
  }
}

function mapScheduleRow(row: Record<string, unknown>): Schedule {
  const total = Number(row.quota_total);
  const booked = Number(row.quota_booked);
  const held = Number(row.quota_held);
  const avail = Math.max(0, total - booked - held);
  return {
    id: String(row.id),
    trip_id: String(row.trip_id),
    start_date: String(row.start_date),
    end_date: String(row.end_date),
    quota_total: total,
    quota_booked: booked,
    quota_held: held,
    available_quota: avail,
    price_override:
      row.price_override !== null && row.price_override !== undefined
        ? Number(row.price_override)
        : null,
    status: avail === 0 ? "FULL" : (String(row.status) as Schedule["status"]),
  };
}

function mapTripRow(
  row: Record<string, unknown>,
  schedules: Schedule[] = []
): Trip {
  const openSchedules = schedules.filter((s) => s.available_quota > 0);
  return {
    id: String(row.id),
    partner_id: String(row.partner_id),
    partner_name: row.partner_name ? String(row.partner_name) : undefined,
    partner_city: row.partner_city ? String(row.partner_city) : undefined,
    partner_verified:
      row.partner_verified !== undefined
        ? Boolean(row.partner_verified)
        : undefined,
    title: String(row.title),
    slug: String(row.slug),
    destination: String(row.destination),
    island_region: String(row.island_region),
    province: String(row.province),
    duration_days: Number(row.duration_days),
    duration_nights: Number(row.duration_nights),
    price_per_pax: Number(row.price_per_pax),
    service_fee_per_pax: Number(row.service_fee_per_pax),
    category: String(row.category),
    activities: JSON.parse(String(row.activities_json || "[]")),
    includes: JSON.parse(String(row.includes_json || "[]")),
    itinerary: JSON.parse(String(row.itinerary_json || "[]")),
    meeting_point: String(row.meeting_point),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    hero_image: String(row.hero_image),
    gallery: JSON.parse(String(row.gallery_json || "[]")),
    rating: Number(row.rating),
    review_count: Number(row.review_count),
    featured: Boolean(row.featured),
    active: Boolean(row.active),
    description: String(row.description),
    schedules,
    next_schedule: openSchedules[0] || schedules[0],
  };
}

export function listTrips(filters?: {
  query?: string;
  destination?: string;
  category?: string;
  maxPricePerPax?: number;
  durationDays?: number;
  partnerId?: string;
  includeInactive?: boolean;
}): Trip[] {
  releaseExpiredHolds();
  const db = getDb();

  let sql = `
    SELECT t.*, p.name as partner_name, p.city as partner_city, p.verified as partner_verified
    FROM trips t
    JOIN partners p ON p.id = t.partner_id
    WHERE p.approval_status = 'APPROVED'
  `;
  const params: (string | number)[] = [];

  if (!filters?.includeInactive) {
    sql += ` AND t.active = 1`;
  }
  if (filters?.partnerId) {
    sql += ` AND t.partner_id = ?`;
    params.push(filters.partnerId);
  }
  if (filters?.destination && filters.destination !== "ALL") {
    sql += ` AND (LOWER(t.destination) LIKE ? OR LOWER(t.island_region) LIKE ? OR LOWER(t.province) LIKE ?)`;
    const d = `%${filters.destination.toLowerCase()}%`;
    params.push(d, d, d);
  }
  if (filters?.category && filters.category !== "ALL") {
    sql += ` AND LOWER(t.category) LIKE ?`;
    params.push(`%${filters.category.toLowerCase()}%`);
  }
  if (filters?.durationDays) {
    sql += ` AND t.duration_days = ?`;
    params.push(filters.durationDays);
  }
  if (filters?.maxPricePerPax) {
    sql += ` AND t.price_per_pax <= ?`;
    params.push(filters.maxPricePerPax);
  }
  if (filters?.query) {
    sql += ` AND (
      LOWER(t.title) LIKE ? OR
      LOWER(t.destination) LIKE ? OR
      LOWER(t.island_region) LIKE ? OR
      LOWER(t.activities_json) LIKE ? OR
      LOWER(t.description) LIKE ?
    )`;
    const q = `%${filters.query.toLowerCase()}%`;
    params.push(q, q, q, q, q);
  }

  sql += ` ORDER BY t.featured DESC, t.rating DESC`;

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  const scheduleStmt = db.prepare(
    `SELECT * FROM schedules WHERE trip_id = ? ORDER BY start_date ASC`
  );

  return rows.map((r) => {
    const scRows = scheduleStmt.all(String(r.id)) as Record<string, unknown>[];
    return mapTripRow(r, scRows.map(mapScheduleRow));
  });
}

export function getTripById(tripId: string): Trip | null {
  releaseExpiredHolds();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT t.*, p.name as partner_name, p.city as partner_city, p.verified as partner_verified
       FROM trips t JOIN partners p ON p.id = t.partner_id
       WHERE t.id = ?`
    )
    .get(tripId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const scRows = db
    .prepare(`SELECT * FROM schedules WHERE trip_id = ? ORDER BY start_date ASC`)
    .all(tripId) as Record<string, unknown>[];
  return mapTripRow(row, scRows.map(mapScheduleRow));
}

export function getScheduleById(scheduleId: string): Schedule | null {
  releaseExpiredHolds();
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM schedules WHERE id = ?`)
    .get(scheduleId) as Record<string, unknown> | undefined;
  return row ? mapScheduleRow(row) : null;
}

export function getSchedulesForTrip(tripId: string): Schedule[] {
  releaseExpiredHolds();
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM schedules WHERE trip_id = ? ORDER BY start_date ASC`)
    .all(tripId) as Record<string, unknown>[];
  return rows.map(mapScheduleRow);
}

export function ensureUserExists(userId: string, fallbackName = "Wisatawan ONE TRIV") {
  const db = getDb();
  const found = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
  if (!found) {
    db.prepare(
      `INSERT OR IGNORE INTO users (id, name, email, password, role, partner_id, avatar_url, created_at)
       VALUES (?, ?, ?, 'demo123', 'TRAVELER', NULL, 'TR', ?)`
    ).run(userId, fallbackName, `${userId}@onetriv.local`, new Date().toISOString());
  }
}

export function saveAgentLog(record: AgentLogRecord): AgentLogRecord {
  const db = getDb();
  ensureUserExists(record.user_id);
  db.prepare(`
    INSERT INTO agent_logs (
      id, user_id, user_goal, parsed_constraints_json, task_plan_json,
      tool_calls_json, assistant_message, clarification_questions_json,
      relaxation_suggestions_json, recommendation_json, offer_token,
      status, engine_mode, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    record.id,
    record.user_id,
    record.user_goal,
    JSON.stringify(record.parsed_constraints),
    JSON.stringify(record.task_plan),
    JSON.stringify(record.tool_calls),
    record.assistant_message,
    JSON.stringify(record.clarification_questions || []),
    JSON.stringify(record.relaxation_suggestions || []),
    record.recommendation ? JSON.stringify(record.recommendation) : null,
    record.offer_token,
    record.status,
    record.engine_mode,
    record.created_at,
    record.updated_at
  );
  return record;
}

export function getAgentLogById(id: string): AgentLogRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM agent_logs WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapAgentLogRow(row) : null;
}

export function listAgentLogs(userId?: string, limit = 15): AgentLogRecord[] {
  const db = getDb();
  const rows = userId
    ? (db
        .prepare(
          "SELECT * FROM agent_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?"
        )
        .all(userId, limit) as Record<string, unknown>[])
    : (db
        .prepare("SELECT * FROM agent_logs ORDER BY created_at DESC LIMIT ?")
        .all(limit) as Record<string, unknown>[]);
  return rows.map(mapAgentLogRow);
}

export function updateAgentLogStatus(id: string, status: AgentLogStatus) {
  const db = getDb();
  db.prepare(`UPDATE agent_logs SET status = ?, updated_at = ? WHERE id = ?`).run(
    status,
    new Date().toISOString(),
    id
  );
}

function mapAgentLogRow(row: Record<string, unknown>): AgentLogRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    user_goal: String(row.user_goal),
    parsed_constraints: JSON.parse(String(row.parsed_constraints_json || "{}")),
    task_plan: JSON.parse(String(row.task_plan_json || "[]")),
    tool_calls: JSON.parse(String(row.tool_calls_json || "[]")),
    assistant_message: String(row.assistant_message),
    clarification_questions: JSON.parse(
      String(row.clarification_questions_json || "[]")
    ),
    relaxation_suggestions: JSON.parse(
      String(row.relaxation_suggestions_json || "[]")
    ),
    recommendation: row.recommendation_json
      ? (JSON.parse(String(row.recommendation_json)) as AgentRecommendation)
      : null,
    offer_token: row.offer_token ? String(row.offer_token) : null,
    status: String(row.status) as AgentLogStatus,
    engine_mode: String(row.engine_mode),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function listBookings(filters?: {
  userId?: string;
  partnerId?: string;
}): BookingRecord[] {
  releaseExpiredHolds();
  const db = getDb();

  let sql = `
    SELECT b.*,
      u.name as user_name,
      p.name as partner_name,
      t.title as trip_title,
      t.destination as trip_destination,
      t.hero_image as trip_hero_image,
      t.duration_days as trip_duration_days,
      t.duration_nights as trip_duration_nights,
      t.meeting_point as trip_meeting_point,
      s.start_date as start_date,
      s.end_date as end_date
    FROM bookings b
    JOIN users u ON u.id = b.user_id
    JOIN partners p ON p.id = b.partner_id
    JOIN trips t ON t.id = b.trip_id
    JOIN schedules s ON s.id = b.schedule_id
    WHERE 1=1
  `;
  const params: string[] = [];
  if (filters?.userId) {
    sql += ` AND b.user_id = ?`;
    params.push(filters.userId);
  }
  if (filters?.partnerId) {
    sql += ` AND b.partner_id = ?`;
    params.push(filters.partnerId);
  }
  sql += ` ORDER BY b.created_at DESC`;

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(mapBookingRow);
}

export function getBookingById(bookingId: string): BookingRecord | null {
  releaseExpiredHolds();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT b.*,
        u.name as user_name,
        p.name as partner_name,
        t.title as trip_title,
        t.destination as trip_destination,
        t.hero_image as trip_hero_image,
        t.duration_days as trip_duration_days,
        t.duration_nights as trip_duration_nights,
        t.meeting_point as trip_meeting_point,
        s.start_date as start_date,
        s.end_date as end_date
      FROM bookings b
      JOIN users u ON u.id = b.user_id
      JOIN partners p ON p.id = b.partner_id
      JOIN trips t ON t.id = b.trip_id
      JOIN schedules s ON s.id = b.schedule_id
      WHERE b.id = ?`
    )
    .get(bookingId) as Record<string, unknown> | undefined;
  return row ? mapBookingRow(row) : null;
}

function mapBookingRow(r: Record<string, unknown>): BookingRecord {
  return {
    id: String(r.id),
    booking_code: String(r.booking_code),
    user_id: String(r.user_id),
    user_name: r.user_name ? String(r.user_name) : undefined,
    partner_id: String(r.partner_id),
    partner_name: r.partner_name ? String(r.partner_name) : undefined,
    trip_id: String(r.trip_id),
    trip_title: r.trip_title ? String(r.trip_title) : undefined,
    trip_destination: r.trip_destination
      ? String(r.trip_destination)
      : undefined,
    trip_hero_image: r.trip_hero_image ? String(r.trip_hero_image) : undefined,
    trip_duration_days: r.trip_duration_days
      ? Number(r.trip_duration_days)
      : undefined,
    trip_duration_nights:
      r.trip_duration_nights !== undefined
        ? Number(r.trip_duration_nights)
        : undefined,
    trip_meeting_point: r.trip_meeting_point
      ? String(r.trip_meeting_point)
      : undefined,
    schedule_id: String(r.schedule_id),
    start_date: r.start_date ? String(r.start_date) : undefined,
    end_date: r.end_date ? String(r.end_date) : undefined,
    agent_log_id: r.agent_log_id ? String(r.agent_log_id) : null,
    offer_token: r.offer_token ? String(r.offer_token) : null,
    pax_count: Number(r.pax_count),
    unit_price: Number(r.unit_price),
    service_fee_total: Number(r.service_fee_total),
    total_price: Number(r.total_price),
    contact_name: String(r.contact_name),
    contact_phone: String(r.contact_phone),
    notes: r.notes ? String(r.notes) : null,
    booking_status: String(r.booking_status) as BookingRecord["booking_status"],
    payment_status: String(r.payment_status) as BookingRecord["payment_status"],
    payment_method: r.payment_method ? String(r.payment_method) : null,
    midtrans_order_id: String(r.midtrans_order_id),
    midtrans_snap_token: String(r.midtrans_snap_token),
    hold_expires_at: r.hold_expires_at ? String(r.hold_expires_at) : null,
    weather_snapshot: r.weather_snapshot_json
      ? JSON.parse(String(r.weather_snapshot_json))
      : null,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}

export function listSavedTripIds(userId: string): string[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT trip_id FROM saved_trips WHERE user_id = ?")
    .all(userId) as { trip_id: string }[];
  return rows.map((r) => r.trip_id);
}

export function toggleSavedTrip(userId: string, tripId: string): boolean {
  const db = getDb();
  const existing = db
    .prepare("SELECT 1 FROM saved_trips WHERE user_id = ? AND trip_id = ?")
    .get(userId, tripId);
  if (existing) {
    db.prepare("DELETE FROM saved_trips WHERE user_id = ? AND trip_id = ?").run(
      userId,
      tripId
    );
    return false;
  } else {
    db.prepare(
      "INSERT INTO saved_trips (user_id, trip_id, created_at) VALUES (?, ?, ?)"
    ).run(userId, tripId, new Date().toISOString());
    return true;
  }
}
