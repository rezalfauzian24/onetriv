import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getBookingById, getDb, listAllUsers } from "@/lib/db";

const PartnerBookingDecisionSchema = z.object({
  actorUserId: z.string().min(1),
  bookingId: z.string().min(1),
  action: z.enum(["CONFIRM", "REJECT"]),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = PartnerBookingDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Aksi tidak valid" },
        { status: 400 }
      );
    }

    const { actorUserId, bookingId, action } = parsed.data;
    const actor = listAllUsers().find((u) => u.id === actorUserId);
    const booking = getBookingById(bookingId);

    if (!booking) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    // Tabel 2 Proposal: "Mitra hanya mengakses data miliknya"
    if (
      !actor ||
      (actor.role !== "ADMIN" &&
        (actor.role !== "PARTNER" ||
          actor.partner_approval_status !== "APPROVED" ||
          actor.partner_id !== booking.partner_id))
    ) {
      return NextResponse.json(
        {
          error:
            "Akses ditolak: Mitra hanya dapat mengonfirmasi atau menolak pesanan miliknya.",
        },
        { status: 403 }
      );
    }

    const db = getDb();
    const nowIso = new Date().toISOString();

    db.exec("BEGIN IMMEDIATE");
    try {
      if (action === "CONFIRM") {
        db.prepare(
          "UPDATE bookings SET booking_status = 'CONFIRMED', updated_at = ? WHERE id = ?"
        ).run(nowIso, bookingId);
      } else {
        if (booking.booking_status === "SLOT_HELD") {
          db.prepare(
            "UPDATE schedules SET quota_held = MAX(0, quota_held - ?) WHERE id = ?"
          ).run(booking.pax_count, booking.schedule_id);
        } else if (
          booking.booking_status === "WAITING_PARTNER_CONFIRMATION" ||
          booking.booking_status === "CONFIRMED"
        ) {
          db.prepare(
            "UPDATE schedules SET quota_booked = MAX(0, quota_booked - ?) WHERE id = ?"
          ).run(booking.pax_count, booking.schedule_id);
        }

        const nextPayment =
          booking.payment_status === "PAID_SANDBOX"
            ? "REFUNDED_SANDBOX"
            : booking.payment_status;

        db.prepare(
          "UPDATE bookings SET booking_status = 'REJECTED_BY_PARTNER', payment_status = ?, updated_at = ? WHERE id = ?"
        ).run(nextPayment, nowIso, bookingId);
      }
      db.exec("COMMIT");
    } catch (txErr) {
      db.exec("ROLLBACK");
      throw txErr;
    }

    return NextResponse.json({
      booking: getBookingById(bookingId),
      message:
        action === "CONFIRM"
          ? "Keberangkatan pesanan berhasil dikonfirmasi oleh Mitra!"
          : "Pesanan ditolak oleh Mitra dan kuota telah dikembalikan ke jadwal.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses pesanan mitra" },
      { status: 500 }
    );
  }
}
