import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, getTripById, listAllUsers } from "@/lib/db";

const CreatePartnerTripSchema = z.object({
  actorUserId: z.string().min(1),
  title: z.string().min(5),
  destination: z.string().min(2),
  island_region: z.string().min(2),
  province: z.string().min(2),
  duration_days: z.number().int().min(1).max(14),
  duration_nights: z.number().int().min(0).max(13),
  price_per_pax: z.number().int().min(100000),
  category: z.string().min(2),
  activities: z.array(z.string()).min(1),
  meeting_point: z.string().min(3),
  latitude: z.number().min(-12).max(8),
  longitude: z.number().min(94).max(142),
  hero_image: z.string().url().optional(),
  description: z.string().min(10),
  initial_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  initial_quota: z.number().int().min(2).max(60),
});

const PatchPartnerTripSchema = z.object({
  actorUserId: z.string().min(1),
  tripId: z.string().min(1),
  price_per_pax: z.number().int().min(100000).optional(),
  active: z.boolean().optional(),
});

function resolveAuthorizedPartnerId(actorUserId: string): string | null {
  const user = listAllUsers().find((u) => u.id === actorUserId);
  if (!user) return null;
  if (
    user.role === "PARTNER" &&
    user.partner_id &&
    user.partner_approval_status === "APPROVED"
  ) {
    return user.partner_id;
  }
  if (user.role === "ADMIN") return "ADMIN_ALL";
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CreatePartnerTripSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input paket tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const partnerScope = resolveAuthorizedPartnerId(d.actorUserId);
    if (!partnerScope || partnerScope === "ADMIN_ALL") {
      return NextResponse.json(
        { error: "Hanya akun Mitra terautentikasi yang dapat menambah paket miliknya." },
        { status: 403 }
      );
    }

    const db = getDb();
    const tripId = `trp-custom-${crypto.randomBytes(3).toString("hex")}`;
    const slug = `${d.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}-${crypto.randomBytes(2).toString("hex")}`;
    const nowIso = new Date().toISOString();

    const [y, m, day] = d.initial_start_date.split("-").map(Number);
    const endDt = new Date(y, m - 1, day + Math.max(0, d.duration_days - 1));
    const endIso = `${endDt.getFullYear()}-${String(endDt.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(endDt.getDate()).padStart(2, "0")}`;

    db.exec("BEGIN");
    try {
      db.prepare(`
        INSERT INTO trips (
          id, partner_id, title, slug, destination, island_region, province,
          duration_days, duration_nights, price_per_pax, service_fee_per_pax,
          category, activities_json, includes_json, itinerary_json, meeting_point,
          latitude, longitude, hero_image, gallery_json, rating, review_count,
          featured, active, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 35000, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 4.90, 1, 0, 1, ?, ?)
      `).run(
        tripId,
        partnerScope,
        d.title,
        slug,
        d.destination,
        d.island_region,
        d.province,
        d.duration_days,
        d.duration_nights,
        d.price_per_pax,
        d.category,
        JSON.stringify(d.activities),
        JSON.stringify([
          "Transportasi lokal & kapal open trip",
          "Pemandu wisata resmi mitra UMKM",
          "Dokumentasi perjalanan & tiket kawasan",
        ]),
        JSON.stringify([
          {
            day: 1,
            title: `Eksplorasi Utama ${d.destination}`,
            highlights: d.activities,
          },
        ]),
        d.meeting_point,
        d.latitude,
        d.longitude,
        d.hero_image ||
          "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1400&q=85",
        d.description,
        nowIso
      );

      db.prepare(`
        INSERT INTO schedules (
          id, trip_id, start_date, end_date, quota_total, quota_booked, quota_held, price_override, status, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, 0, NULL, 'OPEN', ?)
      `).run(
        `sch-${tripId}-1`,
        tripId,
        d.initial_start_date,
        endIso,
        d.initial_quota,
        nowIso
      );

      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }

    return NextResponse.json({ trip: getTripById(tripId) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan paket mitra" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PatchPartnerTripSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data perubahan tidak valid" },
        { status: 400 }
      );
    }

    const { actorUserId, tripId, price_per_pax, active } = parsed.data;
    const partnerScope = resolveAuthorizedPartnerId(actorUserId);
    const existing = getTripById(tripId);

    if (!existing) {
      return NextResponse.json({ error: "Paket tidak ditemukan." }, { status: 404 });
    }

    // Tabel 2 Proposal: "Mitra hanya mengakses data miliknya"
    if (
      !partnerScope ||
      (partnerScope !== "ADMIN_ALL" && existing.partner_id !== partnerScope)
    ) {
      return NextResponse.json(
        { error: "Akses ditolak: Mitra hanya dapat mengelola paket miliknya sendiri." },
        { status: 403 }
      );
    }

    const db = getDb();
    if (price_per_pax !== undefined) {
      db.prepare("UPDATE trips SET price_per_pax = ? WHERE id = ?").run(
        price_per_pax,
        tripId
      );
    }
    if (active !== undefined) {
      db.prepare("UPDATE trips SET active = ? WHERE id = ?").run(
        active ? 1 : 0,
        tripId
      );
    }

    return NextResponse.json({ trip: getTripById(tripId) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui paket" },
      { status: 500 }
    );
  }
}
