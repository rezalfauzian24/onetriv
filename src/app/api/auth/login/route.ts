import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticateUser } from "@/lib/db";

const LoginSchema = z.object({
  email: z.string().email("Format email tidak valid."),
  password: z.string().min(3, "Masukkan kata sandi."),
  expectedRole: z.enum(["TRAVELER", "PARTNER", "ADMIN"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const user = authenticateUser(parsed.data.email, parsed.data.password);
    if (!user) {
      return NextResponse.json(
        { error: "Email atau kata sandi salah." },
        { status: 401 }
      );
    }

    if (parsed.data.expectedRole && user.role !== parsed.data.expectedRole) {
      if (parsed.data.expectedRole === "ADMIN") {
        return NextResponse.json(
          { error: "Halaman ini khusus untuk akun Admin." },
          { status: 403 }
        );
      }
      if (user.role === "ADMIN") {
        return NextResponse.json(
          { error: "Akun Admin masuk melalui halaman terpisah (/admin)." },
          { status: 403 }
        );
      }
      return NextResponse.json(
        {
          error: `Akun ini terdaftar sebagai ${
            user.role === "TRAVELER" ? "Wisatawan" : "Mitra"
          }. Silakan pilih tab yang sesuai.`,
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ user });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal masuk" },
      { status: 500 }
    );
  }
}
