import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { registerPartnerApplication, registerTraveler } from "@/lib/db";

const RegisterTravelerSchema = z.object({
  role: z.literal("TRAVELER"),
  name: z.string().min(2, "Nama minimal 2 karakter."),
  email: z.string().email("Email tidak valid."),
  password: z.string().min(4, "Kata sandi minimal 4 karakter."),
});

const RegisterPartnerSchema = z.object({
  role: z.literal("PARTNER"),
  ownerName: z.string().min(2, "Nama penanggung jawab minimal 2 karakter."),
  email: z.string().email("Email tidak valid."),
  password: z.string().min(4, "Kata sandi minimal 4 karakter."),
  businessName: z.string().min(3, "Nama usaha open trip wajib diisi."),
  city: z.string().min(2, "Kota operasional wajib diisi."),
  whatsapp: z.string().min(7, "Nomor WhatsApp usaha wajib diisi."),
  description: z.string().max(300).optional(),
});

const RegisterUnionSchema = z.discriminatedUnion("role", [
  RegisterTravelerSchema,
  RegisterPartnerSchema,
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RegisterUnionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pendaftaran belum lengkap" },
        { status: 400 }
      );
    }

    if (parsed.data.role === "TRAVELER") {
      const user = registerTraveler({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      return NextResponse.json({
        user,
        message: "Pendaftaran wisatawan berhasil! Anda langsung masuk.",
      });
    }

    const user = registerPartnerApplication({
      ownerName: parsed.data.ownerName,
      email: parsed.data.email,
      password: parsed.data.password,
      businessName: parsed.data.businessName,
      city: parsed.data.city,
      whatsapp: parsed.data.whatsapp,
      description: parsed.data.description,
    });

    return NextResponse.json({
      user,
      message:
        "Pendaftaran mitra terkirim dan berstatus menunggu persetujuan Admin.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mendaftar" },
      { status: 400 }
    );
  }
}
