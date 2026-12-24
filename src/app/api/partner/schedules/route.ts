import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, getScheduleById, getTripById, listAllUsers } from "@/lib/db";

const AddScheduleSchema = z.object({
  actorUserId: z.string().min(1),
  tripId: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quotaTotal: z.number().int().min(1).max(100),
});

const UpdateScheduleSchema = z.object({
  actorUserId: z.string().min(1),
  scheduleId: z.string().min(1),
  quotaTotal: z.number().int().min(1).max(100),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = AddScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data jadwal tidak valid" },
        { status: 400 }
      );
    }

    const { actorUserId, tripId, startDate, quotaTotal } = parsed.data;
    const actor = listAllUsers().find((u) => u.id === actorUserId);
    const trip = getTripById(tripId);
    if (!trip) {
      return NextResponse.json({ error: "Paket tidak ditemukan." }, { status: 404 });
    }

    if (
      !actor ||
      (actor.role !== "ADMIN" &&
        (actor.role !== "PARTNER" ||
          actor.partner_approval_status !== "APPROVED" ||
          actor.partner_id !== trip.partner_id))
    ) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda hanya dapat menambah jadwal pada paket milik Anda." },
        { status: 403 }
      );
    }

    const [y, m, d] = startDate.split("-").map(Number);
    const endDt = new Date(y, m - 1, d + Math.max(0, trip.duration_days - 1));
    const endDate = `${endDt.getFullYear()}-${String(endDt.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(endDt.getDate()).padStart(2, "0")}`;

    const scheduleId = `sch-${tripId}-${crypto.randomBytes(2).toString("hex")}`;
    const db = getDb();
    db.prepare(`
      INSERT INTO schedules (
        id, trip_id, start_date, end_date, quota_total, quota_booked, quota_held, price_override, status, created_at
      ) VALUES (?, ?, ?, ?, ?, 0, 0, NULL, 'OPEN', ?)
    `).run(scheduleId, tripId, startDate, endDate, quotaTotal, new Date().toISOString());

    return NextResponse.json({ schedule: getScheduleById(scheduleId) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menambah jadwal" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = UpdateScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Kuota tidak valid" },
        { status: 400 }
      );
    }

    const { actorUserId, scheduleId, quotaTotal } = parsed.data;
    const schedule = getScheduleById(scheduleId);
    if (!schedule) {
      return NextResponse.json({ error: "Jadwal tidak ditemukan." }, { status: 404 });
    }
    const trip = getTripById(schedule.trip_id);
    const actor = listAllUsers().find((u) => u.id === actorUserId);

    if (
      !actor ||
      !trip ||
      (actor.role !== "ADMIN" &&
        (actor.role !== "PARTNER" ||
          actor.partner_approval_status !== "APPROVED" ||
          actor.partner_id !== trip.partner_id))
    ) {
      return NextResponse.json(
        { error: "Akses ditolak: Mitra hanya mengakses data miliknya." },
        { status: 403 }
      );
    }

    const minAllowed = schedule.quota_booked + schedule.quota_held;
    if (quotaTotal < minAllowed) {
      return NextResponse.json(
        {
          error: `Kuota total tidak boleh lebih kecil dari slot yang sedang terisi/ditahan (${minAllowed} slot).`,
        },
        { status: 409 }
      );
    }

    const db = getDb();
    db.prepare("UPDATE schedules SET quota_total = ? WHERE id = ?").run(
      quotaTotal,
      scheduleId
    );
    return NextResponse.json({ schedule: getScheduleById(scheduleId) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui kuota" },
      { status: 500 }
    );
  }
}
