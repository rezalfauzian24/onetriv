import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listSavedTripIds, toggleSavedTrip } from "@/lib/db";

const ToggleSavedSchema = z.object({
  userId: z.string().min(1),
  tripId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ToggleSavedSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid" }, { status: 400 });
    }
    const saved = toggleSavedTrip(parsed.data.userId, parsed.data.tripId);
    return NextResponse.json({
      saved,
      savedTripIds: listSavedTripIds(parsed.data.userId),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan favorit" },
      { status: 500 }
    );
  }
}
