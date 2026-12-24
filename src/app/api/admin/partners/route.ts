import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getUserById,
  listAllPartners,
  updatePartnerApprovalStatus,
} from "@/lib/db";

const AdminPartnerDecisionSchema = z.object({
  adminUserId: z.string().min(1),
  partnerId: z.string().min(1),
  action: z.enum(["APPROVE", "REJECT"]),
});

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
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = AdminPartnerDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const admin = getUserById(parsed.data.adminUserId);
    if (!admin || admin.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Hanya Admin yang dapat menyetujui atau menolak mitra." },
        { status: 403 }
      );
    }

    const nextStatus =
      parsed.data.action === "APPROVE" ? "APPROVED" : "REJECTED";
    const partner = updatePartnerApprovalStatus(
      parsed.data.partnerId,
      nextStatus
    );
    if (!partner) {
      return NextResponse.json(
        { error: "Data pengajuan mitra tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      partner,
      partners: listAllPartners(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses" },
      { status: 500 }
    );
  }
}
