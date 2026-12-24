import { NextRequest, NextResponse } from "next/server";
import {
  getUserById,
  listAgentLogs,
  listAllPartners,
  listAllUsers,
  listBookings,
  listTrips,
} from "@/lib/db";

export async function GET(req: NextRequest) {
  const adminUserId = req.nextUrl.searchParams.get("adminUserId") || "";
  const admin = getUserById(adminUserId);
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Akses khusus Admin." },
      { status: 403 }
    );
  }

  return NextResponse.json({
    partners: listAllPartners(),
    trips: listTrips({ includeInactive: true }),
    bookings: listBookings(),
    agentLogs: listAgentLogs(undefined, 30),
    users: listAllUsers(),
  });
}
