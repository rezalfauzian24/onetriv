import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toolCalculatePrice } from "@/lib/agent-tools";
import {
  ensureUserExists,
  getBookingById,
  getDb,
  getScheduleById,
  getTripById,
  listBookings,
  releaseExpiredHolds,
} from "@/lib/db";
import { getWeatherForecast } from "@/lib/weather";

const DirectHoldSchema = z.object({
  userId: z.string().min(1),
  tripId: z.string().min(1),
  scheduleId: z.string().min(1),
  paxCount: z.number().int().min(1).max(20),
  contactName: z.string().min(2),
  contactPhone: z.string().min(6),
  notes: z.string().max(300).optional(),
});

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId") || undefined;
  const partnerId = req.nextUrl.searchParams.get("partnerId") || undefined;
  return NextResponse.json({ bookings: listBookings({ userId, partnerId }) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = DirectHoldSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pemesanan tidak valid" },
        { status: 400 }
      );
    }

    releaseExpiredHolds();
    const {
      userId,
      tripId,
      scheduleId,
      paxCount,
      contactName,
      contactPhone,
      notes,
    } = parsed.data;
    ensureUserExists(userId, contactName);

    const trip = getTripById(tripId);
    const schedule = getScheduleById(scheduleId);
    if (!trip || !schedule || schedule.trip_id !== trip.id) {
      return NextResponse.json(
        { error: "Paket open trip atau jadwal tidak valid." },
        { status: 404 }
      );
    }

    const pricing = toolCalculatePrice({
      trip_id: trip.id,
      schedule_id: schedule.id,
      pax_count: paxCount,
    });

    const weather = await getWeatherForecast({
      destination: trip.destination,
      latitude: trip.latitude,
      longitude: trip.longitude,
      target_date: schedule.start_date,
      duration_days: trip.duration_days,
    });

    const db = getDb();
    const bookingId = `bkg-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const bookingCode = `OT-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const midtransOrderId = `MID-${bookingCode}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;
    const midtransSnapToken = `SNAP-${crypto
      .randomBytes(8)
      .toString("hex")
      .toUpperCase()}`;
    const now = new Date();
    const holdExpiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
    const nowIso = now.toISOString();

    db.exec("BEGIN IMMEDIATE");
    try {
      const freshSch = db
        .prepare("SELECT * FROM schedules WHERE id = ?")
        .get(schedule.id) as {
        quota_total: number;
        quota_booked: number;
        quota_held: number;
        status: string;
      };
      const avail =
        freshSch.quota_total - freshSch.quota_booked - freshSch.quota_held;
      if (freshSch.status !== "OPEN" || avail < paxCount) {
        db.exec("ROLLBACK");
        return NextResponse.json(
          { error: `Sisa kuota tidak mencukupi (tersisa ${Math.max(0, avail)} slot).` },
          { status: 409 }
        );
      }

      db.prepare(
        "UPDATE schedules SET quota_held = quota_held + ? WHERE id = ?"
      ).run(paxCount, schedule.id);

      db.prepare(`
        INSERT INTO bookings (
          id, booking_code, user_id, partner_id, trip_id, schedule_id,
          agent_log_id, offer_token, pax_count, unit_price, service_fee_total, total_price,
          contact_name, contact_phone, notes, booking_status, payment_status,
          payment_method, midtrans_order_id, midtrans_snap_token, hold_expires_at,
          weather_snapshot_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, 'SLOT_HELD', 'PENDING_SANDBOX', NULL, ?, ?, ?, ?, ?, ?)
      `).run(
        bookingId,
        bookingCode,
        userId,
        trip.partner_id,
        trip.id,
        schedule.id,
        paxCount,
        pricing.unit_price,
        pricing.service_fee_total,
        pricing.total_price,
        contactName,
        contactPhone,
        notes || "Pemesanan langsung melalui katalog ONE TRIV",
        midtransOrderId,
        midtransSnapToken,
        holdExpiresAt,
        JSON.stringify(weather),
        nowIso,
        nowIso
      );

      db.exec("COMMIT");
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }

    return NextResponse.json({ booking: getBookingById(bookingId) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menahan slot" },
      { status: 500 }
    );
  }
}
