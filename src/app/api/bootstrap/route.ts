import { NextRequest, NextResponse } from "next/server";
import {
  getUserById,
  listAgentLogs,
  listAllPartners,
  listAllUsers,
  listBookings,
  listSavedTripIds,
  listTrips,
} from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const userId = req.nextUrl.searchParams.get("userId") || "usr-traveler-1";
    const users = listAllUsers();
    const activeUser = getUserById(userId) || users[0];
    const partners = listAllPartners();

    const isApprovedPartner =
      activeUser.role === "PARTNER" &&
      activeUser.partner_approval_status === "APPROVED";

    const trips = listTrips({
      includeInactive: isApprovedPartner || activeUser.role === "ADMIN",
    });
    const savedTripIds = listSavedTripIds(activeUser.id);

    const bookings =
      isApprovedPartner && activeUser.partner_id
        ? listBookings({ partnerId: activeUser.partner_id })
        : activeUser.role === "PARTNER"
          ? []
          : activeUser.role === "ADMIN"
            ? listBookings()
            : listBookings({ userId: activeUser.id });

    const agentLogs =
      activeUser.role === "ADMIN"
        ? listAgentLogs(undefined, 20)
        : listAgentLogs(activeUser.id, 15);

    return NextResponse.json({
      activeUser,
      users,
      partners,
      trips,
      savedTripIds,
      bookings,
      agentLogs,
      hasServerGeminiKey: Boolean(
        process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY
      ),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bootstrap error" },
      { status: 500 }
    );
  }
}
