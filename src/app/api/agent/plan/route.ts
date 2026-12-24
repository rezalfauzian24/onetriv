import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runOneTrivAgent } from "@/lib/agent-orchestrator";

const AgentPlanSchema = z.object({
  userId: z.string().min(1).default("usr-traveler-1"),
  goal: z
    .string()
    .min(3, "Tuliskan kebutuhan perjalanan Anda minimal 3 karakter.")
    .max(600),
  customApiKey: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = AgentPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const logRecord = await runOneTrivAgent({
      userId: parsed.data.userId,
      goal: parsed.data.goal,
      customApiKey: parsed.data.customApiKey,
    });

    return NextResponse.json({ log: logRecord });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menjalankan agen AI" },
      { status: 500 }
    );
  }
}
