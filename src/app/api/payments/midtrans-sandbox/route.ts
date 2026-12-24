import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getBookingById, getDb, releaseExpiredHolds } from "@/lib/db";

const MidtransSandboxSchema = z.object({
  bookingId: z.string().min(1),
  action: z.enum(["PAY_SUCCESS", "CANCEL_HOLD"]),
  paymentMethod: z
    .enum([
      "QRIS Midtrans Sandbox",
      "BCA Virtual Account (Sandbox)",
      "Mandiri Bill Sandbox",
      "GoPay Sandbox",
    ])
    .default("QRIS Midtrans Sandbox"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = MidtransSandboxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pembayaran tidak valid" },
        { status: 400 }
      );
    }

    releaseExpiredHolds();
    const { bookingId, action, paymentMethod } = parsed.data;
    const existing = getBookingById(bookingId);
    if (!existing) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    if (existing.booking_status !== "SLOT_HELD") {
      return NextResponse.json(
        {
          error: `Status pesanan saat ini adalah ${existing.booking_status}, tidak dapat memproses simulasi pembayaran ulang.`,
        },
        { status: 409 }
      );
    }

    const db = getDb();
    const nowIso = new Date().toISOString();

    db.exec("BEGIN IMMEDIATE");
    try {
      if (action === "CANCEL_HOLD") {
        db.prepare(
          "UPDATE schedules SET quota_held = MAX(0, quota_held - ?) WHERE id = ?"
        ).run(existing.pax_count, existing.schedule_id);
        db.prepare(
          "UPDATE bookings SET booking_status = 'CANCELLED', payment_status = 'UNPAID', hold_expires_at = NULL, updated_at = ? WHERE id = ?"
        ).run(nowIso, bookingId);
      } else {
        // PAY_SUCCESS: pindahkan quota_held menjadi quota_booked permanen, menunggu konfirmasi Mitra UMKM
        db.prepare(
          "UPDATE schedules SET quota_held = MAX(0, quota_held - ?), quota_booked = quota_booked + ? WHERE id = ?"
        ).run(existing.pax_count, existing.pax_count, existing.schedule_id);
        db.prepare(
          `UPDATE bookings
           SET booking_status = 'WAITING_PARTNER_CONFIRMATION',
               payment_status = 'PAID_SANDBOX',
               payment_method = ?,
               hold_expires_at = NULL,
               updated_at = ?
           WHERE id = ?`
        ).run(paymentMethod, nowIso, bookingId);
      }
      db.exec("COMMIT");
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }

    return NextResponse.json({
      booking: getBookingById(bookingId),
      message:
        action === "PAY_SUCCESS"
          ? "Simulasi pembayaran Midtrans Sandbox berhasil! Pesanan diteruskan ke Dashboard Mitra untuk konfirmasi keberangkatan."
          : "Penahanan slot dibatalkan dan kuota dikembalikan.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal simulasi Midtrans Sandbox" },
      { status: 500 }
    );
  }
}
