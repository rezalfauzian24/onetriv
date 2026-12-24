import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toolCalculatePrice } from "@/lib/agent-tools";
import {
  ensureUserExists,
  getAgentLogById,
  getBookingById,
  getDb,
  getScheduleById,
  getTripById,
  releaseExpiredHolds,
  updateAgentLogStatus,
} from "@/lib/db";

const ApprovalDecisionSchema = z.object({
  agentLogId: z.string().min(1),
  offerToken: z.string().min(1),
  userId: z.string().min(1),
  decision: z.enum(["APPROVE_AND_HOLD", "ADJUST", "REJECT"]),
  contactName: z.string().min(2).optional(),
  contactPhone: z.string().min(6).optional(),
  notes: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ApprovalDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Permintaan tidak valid" },
        { status: 400 }
      );
    }

    const {
      agentLogId,
      offerToken,
      userId,
      decision,
      contactName,
      contactPhone,
      notes,
    } = parsed.data;

    const agentLog = getAgentLogById(agentLogId);
    if (!agentLog || !agentLog.recommendation) {
      return NextResponse.json(
        { error: "Data rekomendasi agen tidak ditemukan." },
        { status: 404 }
      );
    }

    // Tabel 2 Proposal: "Persetujuan berlaku hanya untuk satu rincian penawaran"
    if (agentLog.offer_token !== offerToken) {
      return NextResponse.json(
        {
          error:
            "Token penawaran tidak cocok. Persetujuan hanya berlaku untuk satu rincian penawaran terverifikasi.",
        },
        { status: 409 }
      );
    }

    if (agentLog.status !== "AWAITING_APPROVAL") {
      return NextResponse.json(
        {
          error: `Penawaran ini sudah berstatus ${agentLog.status}. Buat pencarian atau penyesuaian baru untuk penawaran berikutnya.`,
        },
        { status: 409 }
      );
    }

    if (decision === "REJECT") {
      updateAgentLogStatus(agentLogId, "REJECTED");
      return NextResponse.json({
        status: "REJECTED",
        message: "Rekomendasi ditolak oleh pengguna. Tidak ada slot atau pesanan yang dibuat.",
      });
    }

    if (decision === "ADJUST") {
      updateAgentLogStatus(agentLogId, "ADJUSTED");
      return NextResponse.json({
        status: "ADJUSTED",
        message: "Penawaran ditandai untuk penyesuaian batasan baru.",
      });
    }

    // APPROVE_AND_HOLD -> Eksekusi operasi tulis di backend setelah disetujui manusia!
    releaseExpiredHolds();
    ensureUserExists(userId, contactName || "Wisatawan ONE TRIV");
    const rec = agentLog.recommendation;
    const trip = getTripById(rec.trip.id);
    const schedule = getScheduleById(rec.schedule.id);

    if (!trip || !schedule) {
      return NextResponse.json(
        { error: "Paket atau jadwal keberangkatan tidak lagi aktif." },
        { status: 404 }
      );
    }

    const verifiedPricing = toolCalculatePrice({
      trip_id: trip.id,
      schedule_id: schedule.id,
      pax_count: rec.pax_count,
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

      const availableNow =
        freshSch.quota_total - freshSch.quota_booked - freshSch.quota_held;
      if (freshSch.status !== "OPEN" || availableNow < rec.pax_count) {
        db.exec("ROLLBACK");
        return NextResponse.json(
          {
            error: `Maaf, sisa kuota terbaru hanya ${Math.max(
              0,
              availableNow
            )} slot (dibutuhkan ${rec.pax_count} slot).`,
          },
          { status: 409 }
        );
      }

      // Pastikan offer_token belum pernah dipakai di tabel bookings
      const dupToken = db
        .prepare("SELECT id FROM bookings WHERE offer_token = ?")
        .get(offerToken);
      if (dupToken) {
        db.exec("ROLLBACK");
        return NextResponse.json(
          { error: "Token penawaran ini sudah pernah digunakan." },
          { status: 409 }
        );
      }

      db.prepare(
        "UPDATE schedules SET quota_held = quota_held + ? WHERE id = ?"
      ).run(rec.pax_count, schedule.id);

      db.prepare(`
        INSERT INTO bookings (
          id, booking_code, user_id, partner_id, trip_id, schedule_id,
          agent_log_id, offer_token, pax_count, unit_price, service_fee_total, total_price,
          contact_name, contact_phone, notes, booking_status, payment_status,
          payment_method, midtrans_order_id, midtrans_snap_token, hold_expires_at,
          weather_snapshot_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SLOT_HELD', 'PENDING_SANDBOX', NULL, ?, ?, ?, ?, ?, ?)
      `).run(
        bookingId,
        bookingCode,
        userId,
        trip.partner_id,
        trip.id,
        schedule.id,
        agentLogId,
        offerToken,
        rec.pax_count,
        verifiedPricing.unit_price,
        verifiedPricing.service_fee_total,
        verifiedPricing.total_price,
        contactName || "Rezal Fauzian",
        contactPhone || "0812-8877-2026",
        notes || `Disetujui melalui Approval Gate (${offerToken})`,
        midtransOrderId,
        midtransSnapToken,
        holdExpiresAt,
        JSON.stringify(rec.weather),
        nowIso,
        nowIso
      );

      db.prepare(
        "UPDATE agent_logs SET status = 'APPROVED_SLOT_HELD', updated_at = ? WHERE id = ?"
      ).run(nowIso, agentLogId);

      db.exec("COMMIT");
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }

    const createdBooking = getBookingById(bookingId);
    return NextResponse.json({
      status: "APPROVED_SLOT_HELD",
      booking: createdBooking,
      message: `Slot untuk ${rec.pax_count} peserta berhasil ditahan selama 15 menit. Silakan selesaikan pembayaran simulasi Midtrans Sandbox.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses Approval Gate" },
      { status: 500 }
    );
  }
}
