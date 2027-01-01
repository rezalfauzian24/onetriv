import crypto from "node:crypto";
import { Content, FunctionDeclaration, GoogleGenAI, Interactions, Part } from "@google/genai";
import {
  GEMINI_READONLY_TOOLS,
  toolCalculatePrice,
  toolCheckAvailability,
  toolGetWeatherForecast,
  toolSearchTrips,
} from "./agent-tools";
import { getScheduleById, getTripById, listTrips, saveAgentLog } from "./db";
import { SEED_TRIPS } from "./seed-data";
import {
  AgentLogRecord,
  AgentRecommendation,
  AgentTaskStep,
  AgentToolCallRecord,
  ParsedTripConstraints,
} from "./types";

function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString("id-ID")}`;
}

function toISODate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Mengekstrak batasan perjalanan dari bahasa alami Bahasa Indonesia
 * untuk membantu validasi sistem dan fallback deterministik.
 */
export function parseNaturalLanguageGoal(goal: string): ParsedTripConstraints {
  const lower = goal.toLowerCase();

  // 1. Destinasi & Seluruh 38 Provinsi Indonesia
  const aliasMap: { keywords: string[]; canonical: string }[] = [
    { keywords: ["labuan bajo", "bajo", "komodo", "padar", "pink beach", "ntt", "nusa tenggara timur"], canonical: "Labuan Bajo" },
    { keywords: ["nusa penida", "penida", "kelingking", "uluwatu"], canonical: "Bali" },
    { keywords: ["raja ampat", "piaynemo", "wayag", "waisai", "sorong", "papua barat daya"], canonical: "Raja Ampat" },
    { keywords: ["bromo", "kawah ijen", "ijen", "banyuwangi"], canonical: "Bromo" },
    { keywords: ["karimunjawa", "karimun jawa", "jepara"], canonical: "Karimunjawa" },
    { keywords: ["derawan", "kakaban", "maratua", "berau"], canonical: "Derawan" },
    { keywords: ["sabang", "pulau weh", "rubiah", "aceh"], canonical: "Aceh" },
    { keywords: ["danau toba", "toba", "samosir", "medan", "sumut", "sumatera utara"], canonical: "Danau Toba" },
    { keywords: ["mandeh", "harau", "bukittinggi", "padang", "sumbar", "sumatera barat"], canonical: "Mandeh" },
    { keywords: ["bintan", "lagoi", "busung", "kepri", "kepulauan riau", "batam"], canonical: "Bintan" },
    { keywords: ["siak", "pulau rupat", "pekanbaru"], canonical: "Riau" },
    { keywords: ["kerinci", "gunung tujuh", "kayu aro", "danau kaco", "jambi"], canonical: "Kerinci" },
    { keywords: ["pagar alam", "dempo", "palembang", "sungai musi", "sumsel", "sumatera selatan"], canonical: "Sumatera Selatan" },
    { keywords: ["belitung", "pulau lengkuas", "bangka", "babel", "laskar pelangi"], canonical: "Belitung" },
    { keywords: ["pulau tikus", "marlborough", "bengkulu"], canonical: "Bengkulu" },
    { keywords: ["pahawang", "kiluan", "lampung"], canonical: "Lampung" },
    { keywords: ["kepulauan seribu", "pulau seribu", "pulau harapan", "pulau dolphin", "jakarta", "dki"], canonical: "Kepulauan Seribu" },
    { keywords: ["ujung kulon", "peucang", "banten"], canonical: "Ujung Kulon" },
    { keywords: ["ciletuh", "geopark ciletuh", "sukabumi", "jabar", "jawa barat"], canonical: "Sukabumi" },
    { keywords: ["jomblang", "pantai timang", "merapi", "jogja", "yogyakarta", "gunungkidul"], canonical: "Yogyakarta" },
    { keywords: ["gili trawangan", "sembalun", "rinjani", "mandalika", "lombok", "ntb", "nusa tenggara barat"], canonical: "Lombok" },
    { keywords: ["lemukutan", "singkawang", "pontianak", "kalbar", "kalimantan barat"], canonical: "Kalimantan Barat" },
    { keywords: ["tanjung puting", "orangutan", "sekonyer", "klotok", "kalteng", "kalimantan tengah"], canonical: "Tanjung Puting" },
    { keywords: ["lok baintan", "pasar terapung", "loksado", "banjarmasin", "kalsel", "kalimantan selatan"], canonical: "Kalimantan Selatan" },
    { keywords: ["tarakan", "tana tidung", "gunung rian", "kaltara", "kalimantan utara"], canonical: "Kalimantan Utara" },
    { keywords: ["bunaken", "likupang", "manado", "tomohon", "sulut", "sulawesi utara"], canonical: "Bunaken" },
    { keywords: ["botubarani", "saronde", "pulo cinta", "gorontalo"], canonical: "Gorontalo" },
    { keywords: ["togean", "mariona", "ampana", "sulteng", "sulawesi tengah"], canonical: "Togean" },
    { keywords: ["karampuang", "pantai dato", "mamuju", "majene", "sulbar", "sulawesi barat"], canonical: "Sulawesi Barat" },
    { keywords: ["toraja", "tana toraja", "rammang", "makassar", "sulsel", "sulawesi selatan"], canonical: "Toraja" },
    { keywords: ["wakatobi", "pulau hoga", "sultra", "sulawesi tenggara"], canonical: "Wakatobi" },
    { keywords: ["banda neira", "pantai ora", "ambon", "maluku selatan"], canonical: "Banda Neira" },
    { keywords: ["morotai", "dodola", "ternate", "tidore", "malut", "maluku utara"], canonical: "Morotai" },
    { keywords: ["arfak", "danau anggi", "manokwari", "mansinam"], canonical: "Papua Barat" },
    { keywords: ["sentani", "youtefa", "jayapura"], canonical: "Danau Sentani" },
    { keywords: ["cenderawasih", "nabire", "kwatisore", "papua tengah"], canonical: "Teluk Cenderawasih" },
    { keywords: ["lembah baliem", "baliem", "wamena", "habema", "papua pegunungan"], canonical: "Lembah Baliem" },
    { keywords: ["merauke", "wasur", "musamus", "sota", "papua selatan"], canonical: "Merauke" },
  ];

  let destination: string | null = null;
  for (const entry of aliasMap) {
    if (entry.keywords.some((k) => lower.includes(k))) {
      destination = entry.canonical;
      break;
    }
  }

  // Fallback exact province / destination match from all 38 provinces in SEED_TRIPS
  if (!destination) {
    const sortedProvs = [...SEED_TRIPS].sort(
      (a, b) => b.province.length - a.province.length
    );
    for (const t of sortedProvs) {
      if (
        lower.includes(t.province.toLowerCase()) ||
        lower.includes(t.destination.toLowerCase())
      ) {
        destination = t.province;
        break;
      }
    }
  }

  // 2. Durasi (mis. "3 hari 2 malam", "3h2m", "4 hari", "1 hari" / "day tour")
  let duration_days: number | null = null;
  let duration_nights: number | null = null;

  const hmMatch =
    lower.match(/(\d+)\s*hari\s*(\d+)\s*malam/) ||
    lower.match(/(\d+)\s*h\s*(\d+)\s*m\b/) ||
    lower.match(/(\d+)d(\d+)n\b/);
  if (hmMatch) {
    duration_days = Number(hmMatch[1]);
    duration_nights = Number(hmMatch[2]);
  } else {
    const dayOnly = lower.match(/(\d+)\s*hari/);
    if (dayOnly) {
      duration_days = Number(dayOnly[1]);
      duration_nights = Math.max(0, duration_days - 1);
    } else if (lower.includes("sehari") || lower.includes("day tour") || lower.includes("one day")) {
      duration_days = 1;
      duration_nights = 0;
    }
  }

  // 3. Jumlah Peserta (pax_count)
  let pax_count: number | null = null;
  const paxMatch = lower.match(/(?:untuk\s+)?(\d+)\s*(?:orang|peserta|pax)\b/);
  if (paxMatch) {
    pax_count = Number(paxMatch[1]);
  } else if (/\b(?:berdua|couple|2\s*org)\b/.test(lower)) {
    pax_count = 2;
  } else if (/\b(?:sendiri|sendirian|solo)\b/.test(lower)) {
    pax_count = 1;
  } else if (/\bbertiga\b/.test(lower)) {
    pax_count = 3;
  } else if (/\bberempat\b/.test(lower)) {
    pax_count = 4;
  }

  // 4. Anggaran Maksimal (mis. "Rp6 juta", "6,5 juta", "Rp 4.500.000", "5jt", "6000000")
  let max_budget_total: number | null = null;
  const isPerPersonBudget = /(?:per\s*orang|\/orang|\/pax|per\s*pax)/.test(lower);

  const jutaMatch = lower.match(
    /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(?:juta|jt)\b/
  );
  const ribuMatch = lower.match(
    /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(?:ribu|rb)\b/
  );
  const rawRpMatch = lower.match(/rp\.?\s*(\d{1,3}(?:\.\d{3}){2,}|\d{6,9})\b/);

  let parsedAmount: number | null = null;
  if (jutaMatch) {
    const normalized = parseFloat(jutaMatch[1].replace(",", "."));
    parsedAmount = Math.round(normalized * 1_000_000);
  } else if (rawRpMatch) {
    parsedAmount = Number(rawRpMatch[1].replace(/\./g, ""));
  } else if (ribuMatch) {
    const normalized = parseFloat(ribuMatch[1].replace(",", "."));
    parsedAmount = Math.round(normalized * 1_000);
  }

  if (parsedAmount !== null) {
    max_budget_total =
      isPerPersonBudget && pax_count ? parsedAmount * pax_count : parsedAmount;
  }

  // 5. Preferensi Waktu Keberangkatan
  const now = new Date();
  let date_preference: string | null = null;
  let target_start_date: string | null = null;
  let target_end_date: string | null = null;

  const isoDateMatch = lower.match(/\b(202\d-\d{2}-\d{2})\b/);
  const monthsAheadMatch = lower.match(/(\d+)\s*bulan\s*lagi/);
  const weeksAheadMatch = lower.match(/(\d+)\s*minggu\s*lagi/);

  if (isoDateMatch) {
    date_preference = isoDateMatch[1];
    target_start_date = isoDateMatch[1];
  } else if (monthsAheadMatch) {
    const mCount = Number(monthsAheadMatch[1]);
    const dStart = new Date(now);
    dStart.setDate(dStart.getDate() + mCount * 28);
    date_preference = `${mCount} bulan lagi`;
    target_start_date = toISODate(dStart);
  } else if (lower.includes("bulan depan")) {
    const dStart = new Date(now);
    dStart.setDate(dStart.getDate() + 21);
    date_preference = "Bulan depan (>16 hari)";
    target_start_date = toISODate(dStart);
  } else if (weeksAheadMatch) {
    const wCount = Number(weeksAheadMatch[1]);
    const dStart = new Date(now);
    dStart.setDate(dStart.getDate() + wCount * 7 - 2);
    date_preference = `${wCount} minggu lagi`;
    target_start_date = toISODate(dStart);
  } else if (lower.includes("akhir bulan ini") || lower.includes("akhir bulan")) {
    const dStart = new Date(now);
    dStart.setDate(dStart.getDate() + 3);
    const dEnd = new Date(now);
    dEnd.setDate(dEnd.getDate() + 10);
    date_preference = "Akhir bulan ini";
    target_start_date = toISODate(dStart);
    target_end_date = toISODate(dEnd);
  } else if (lower.includes("minggu ini") || lower.includes("akhir pekan") || lower.includes("weekend")) {
    const dStart = new Date(now);
    dStart.setDate(dStart.getDate() + 1);
    const dEnd = new Date(now);
    dEnd.setDate(dEnd.getDate() + 6);
    date_preference = "Minggu ini / Akhir pekan";
    target_start_date = toISODate(dStart);
    target_end_date = toISODate(dEnd);
  } else if (lower.includes("minggu depan")) {
    const dStart = new Date(now);
    dStart.setDate(dStart.getDate() + 5);
    const dEnd = new Date(now);
    dEnd.setDate(dEnd.getDate() + 14);
    date_preference = "Minggu depan";
    target_start_date = toISODate(dStart);
    target_end_date = toISODate(dEnd);
  }

  // 6. Aktivitas Prioritas
  const knownActivities = [
    { key: "snorkeling", matches: ["snorkeling", "snorkel", "bawah laut", "terumbu karang", "manta", "penyu"] },
    { key: "cliff viewpoint", matches: ["cliff", "tebing", "viewpoint", "kelingking"] },
    { key: "sailing phinisi", matches: ["phinisi", "sailing", "kapal", "liveaboard"] },
    { key: "trekking", matches: ["trekking", "hiking", "mendaki", "gunung", "kawah", "sunrise"] },
    { key: "sunset beach", matches: ["sunset", "senja", "pantai"] },
    { key: "culture tour", matches: ["budaya", "culture", "pura", "desa wisata"] },
    { key: "island hopping", matches: ["island hopping", "jelajah pulau", "pulau"] },
  ];

  const priority_activities: string[] = [];
  for (const act of knownActivities) {
    if (act.matches.some((m) => lower.includes(m))) {
      priority_activities.push(act.key);
    }
  }

  return {
    destination,
    duration_days,
    duration_nights,
    pax_count,
    max_budget_total,
    date_preference,
    target_start_date,
    target_end_date,
    priority_activities,
  };
}

/**
 * Menjalankan Agent Orchestrator ONE TRIV:
 * 1. Memvalidasi kelengkapan input (jika jumlah peserta tidak disebutkan, bertanya balik sesuai Bagian D.2).
 * 2. Menggunakan Gemini API (@google/genai `gemini-helium` + Interactions function calling) bila API Key tersedia,
 *    atau Deterministic Autonomous Tool-Calling Planner bila tanpa API Key.
 * 3. Mencatat seluruh jejak eksekusi ke `agent_logs` (tanpa chain-of-thought internal).
 * 4. Menghasilkan kartu `Approval Gate` (atau saran pelonggaran batasan bila tidak ada paket yang memenuhi).
 */
export async function runOneTrivAgent(params: {
  userId: string;
  goal: string;
  customApiKey?: string;
}): Promise<AgentLogRecord> {
  const { userId, goal, customApiKey } = params;
  const logId = `agl-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const nowIso = new Date().toISOString();

  const constraints = parseNaturalLanguageGoal(goal);
  const apiKey =
    customApiKey?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    "";

  // D.2 Proposal: "Jika data kurang (misalnya jumlah peserta), agen bertanya balik."
  if (!constraints.pax_count || constraints.pax_count < 1) {
    const toolCalls: AgentToolCallRecord[] = [];
    if (constraints.destination) {
      const t0 = Date.now();
      const preview = toolSearchTrips({
        destination: constraints.destination,
        duration_days: constraints.duration_days ?? undefined,
        priority_activity: constraints.priority_activities?.[0],
      });
      toolCalls.push({
        id: `tc-${crypto.randomBytes(3).toString("hex")}`,
        step_number: 1,
        tool_name: "search_trips",
        arguments: {
          destination: constraints.destination,
          ...(constraints.duration_days ? { duration_days: constraints.duration_days } : {}),
        },
        result_summary: `Ditemukan ${preview.count} kandidat paket di ${constraints.destination} untuk diperiksa setelah jumlah peserta lengkap.`,
        raw_result: preview,
        duration_ms: Math.max(4, Date.now() - t0),
        status: "SUCCESS",
      });
    }

    const missingItems: string[] = ["Jumlah peserta (misalnya: untuk 2 orang)"];
    if (!constraints.destination) {
      missingItems.push("Destinasi tujuan (misalnya: Labuan Bajo, Bali, Raja Ampat, Bromo, Karimunjawa)");
    }

    const taskPlan: AgentTaskStep[] = [
      {
        id: "step-1",
        label: "Analisis tujuan & kelengkapan batasan wisatawan",
        status: "DONE",
        detail: `Terdeteksi data belum lengkap: ${missingItems.join(" & ")}.`,
      },
      {
        id: "step-2",
        label: "Meminta klarifikasi kepada pengguna sebelum kalkulasi kuota & harga",
        status: "DONE",
        detail: "Menunggu konfirmasi jumlah peserta agar pemeriksaan kuota dan total biaya akurat.",
      },
      {
        id: "step-3",
        label: "Validasi kuota, prakiraan cuaca 16 hari, dan Approval Gate",
        status: "PENDING",
        detail: "Akan dijalankan otomatis setelah data peserta dilengkapi.",
      },
    ];

    const destText = constraints.destination
      ? ` ke **${constraints.destination}**`
      : "";
    const assistantMessage = `Saya siap mencarikan dan memvalidasi paket open trip${destText}! Agar saya dapat memeriksa **sisa kuota aktual** di database dan menghitung **total biaya pasti** lewat fungsi sistem, mohon lengkapi: **berapa jumlah peserta** yang akan berangkat${
      !constraints.destination ? " dan **destinasi mana** yang Anda inginkan" : ""
    }?`;

    const baseGoalClean = goal.trim().replace(/[.?!]+$/, "");
    const sampleDest = constraints.destination ? "" : " Labuan Bajo 3 hari 2 malam";
    const clarificationQuestions = [
      `${baseGoalClean}${sampleDest} untuk 1 orang`,
      `${baseGoalClean}${sampleDest} untuk 2 orang, anggaran maksimal Rp6 juta`,
      `${baseGoalClean}${sampleDest} untuk 4 orang, anggaran maksimal Rp10 juta`,
    ];

    const record: AgentLogRecord = {
      id: logId,
      user_id: userId,
      user_goal: goal,
      parsed_constraints: constraints,
      task_plan: taskPlan,
      tool_calls: toolCalls,
      assistant_message: assistantMessage,
      clarification_questions: clarificationQuestions,
      relaxation_suggestions: [],
      recommendation: null,
      offer_token: null,
      status: "NEEDS_CLARIFICATION",
      engine_mode: apiKey ? "gemini-helium (clarification-guard)" : "one-triv-planner (clarification-guard)",
      created_at: nowIso,
      updated_at: nowIso,
    };

    return saveAgentLog(record);
  }

  const toolCalls: AgentToolCallRecord[] = [];
  let engineMode = "one-triv-autonomous-planner";
  let geminiSummaryNote: string | null = null;

  // Apabila GEMINI_API_KEY tersedia, prioritaskan Gemini Developer API (@google/genai Interactions API)
  // termasuk untuk format key terbaru Google AI Studio berawalan `AQ.`, lalu coba Vertex AI Express bila perlu.
  if (apiKey) {
    try {
      const geminiResult = await executeGeminiToolCallingLoop({
        apiKey,
        goal,
        constraints,
        toolCalls,
      });
      engineMode = "gemini-helium (@google/genai Interactions API)";
      geminiSummaryNote = geminiResult.outputText;
    } catch {
      if (apiKey.startsWith("AQ.")) {
        try {
          const vertexResult = await executeVertexExpressToolCallingLoop({
            apiKey,
            goal,
            constraints,
            toolCalls,
          });
          engineMode = "gemini-helium (Vertex AI Express Function Calling)";
          geminiSummaryNote = vertexResult.outputText;
        } catch {
          engineMode = "one-triv-autonomous-planner (fallback)";
        }
      } else {
        engineMode = "one-triv-autonomous-planner (fallback)";
      }
    }
  }

  // Pastikan keempat tools tervalidasi dijalankan secara sistematis apabila belum dipanggil lengkap
  return buildVerifiedRecommendationAndSave({
    logId,
    userId,
    goal,
    constraints,
    existingToolCalls: toolCalls,
    engineMode,
    geminiSummaryNote,
    nowIso,
  });
}

async function executeSingleReadOnlyTool(
  toolName: string,
  args: Record<string, unknown>,
  constraints: ParsedTripConstraints
): Promise<{
  resultObj: unknown;
  summary: string;
  status: "SUCCESS" | "WARNING";
}> {
  let resultObj: unknown = null;
  let summary = "";
  let status: "SUCCESS" | "WARNING" = "SUCCESS";

  if (toolName === "search_trips") {
    const res = toolSearchTrips({
      destination: args.destination ? String(args.destination) : undefined,
      duration_days: args.duration_days ? Number(args.duration_days) : undefined,
      priority_activity: args.priority_activity
        ? String(args.priority_activity)
        : undefined,
      max_price_per_pax: args.max_price_per_pax
        ? Number(args.max_price_per_pax)
        : undefined,
    });
    resultObj = res;
    summary =
      res.count > 0
        ? `Ditemukan ${res.count} paket: ${res.trips.map((t) => t.title).join(", ")}.`
        : "Tidak ditemukan paket dengan filter tersebut.";
    if (res.count === 0) status = "WARNING";
  } else if (toolName === "check_availability") {
    const res = toolCheckAvailability({
      trip_id: String(args.trip_id),
      required_pax: Number(args.required_pax || constraints.pax_count || 1),
      target_start_date: args.target_start_date
        ? String(args.target_start_date)
        : undefined,
      target_end_date: args.target_end_date
        ? String(args.target_end_date)
        : undefined,
    });
    resultObj = res;
    summary = res.has_sufficient_quota
      ? `${res.available_schedules.length} jadwal tersedia (terdekat ${res.available_schedules[0].start_date}, sisa ${res.available_schedules[0].available_quota} kuota).`
      : `Tidak ada jadwal dengan sisa kuota >= ${res.required_pax} peserta.`;
    if (!res.has_sufficient_quota) status = "WARNING";
  } else if (toolName === "get_weather_forecast") {
    const res = await toolGetWeatherForecast({
      destination: String(args.destination || "Indonesia"),
      latitude: Number(args.latitude || -8.5),
      longitude: Number(args.longitude || 115.5),
      target_date: String(args.target_date),
      duration_days: args.duration_days ? Number(args.duration_days) : 3,
    });
    resultObj = res;
    summary = res.summary;
    if (!res.within_16_days) status = "WARNING";
  } else if (toolName === "calculate_price") {
    const res = toolCalculatePrice({
      trip_id: String(args.trip_id),
      schedule_id: String(args.schedule_id),
      pax_count: Number(args.pax_count || constraints.pax_count || 1),
      budget_limit:
        args.budget_limit !== undefined
          ? Number(args.budget_limit)
          : constraints.max_budget_total,
    });
    resultObj = res;
    summary = `Total ${formatRupiah(res.total_price)} untuk ${res.pax_count} pax (${
      res.within_budget ? "sesuai anggaran" : "melebihi anggaran"
    }).`;
    if (!res.within_budget) status = "WARNING";
  }

  return { resultObj, summary, status };
}

/**
 * Mendukung API Key berawalan `AQ.` (Google Cloud Vertex AI Express Mode)
 */
async function executeVertexExpressToolCallingLoop(params: {
  apiKey: string;
  goal: string;
  constraints: ParsedTripConstraints;
  toolCalls: AgentToolCallRecord[];
}): Promise<{ outputText: string | null }> {
  const { apiKey, goal, constraints, toolCalls } = params;
  const ai = new GoogleGenAI({ vertexai: true, apiKey });

  const todayStr = toISODate(new Date());
  const systemInstruction = `Kamu adalah Agent Orchestrator ONE TRIV, marketplace open trip 38 Provinsi Indonesia.
Hari ini tanggal ${todayStr}.
Aturan ketat:
1. Kamu HANYA memiliki fungsi baca: search_trips, check_availability, get_weather_forecast, calculate_price.
2. Panggil fungsi secara berurutan untuk memvalidasi paket, sisa kuota, cuaca <=16 hari, dan total biaya.
3. Jangan pernah menahan slot atau mengarang paket di luar katalog.`;

  const declarations: FunctionDeclaration[] = GEMINI_READONLY_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    parametersJsonSchema: t.parameters,
  }));

  const contents: Content[] = [
    {
      role: "user",
      parts: [
        {
          text: `Tujuan pengguna: "${goal}"\nEkstraksi awal: ${JSON.stringify(constraints)}`,
        },
      ],
    },
  ];

  let lastText: string | null = null;

  for (let round = 0; round < 5; round++) {
    const resp = await ai.models.generateContent({
      model: "gemini-helium",
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: declarations }],
      },
    });

    if (resp.text) {
      lastText = resp.text;
    }

    const modelContent = resp.candidates?.[0]?.content;
    if (modelContent) {
      contents.push(modelContent);
    }

    const fnCalls = resp.functionCalls || [];
    if (fnCalls.length === 0) break;

    const responseParts: Part[] = [];
    for (const fc of fnCalls) {
      if (!fc.name) continue;
      const args = (fc.args || {}) as Record<string, unknown>;
      const t0 = Date.now();
      const { resultObj, summary, status } = await executeSingleReadOnlyTool(
        fc.name,
        args,
        constraints
      );

      toolCalls.push({
        id: `tc-${crypto.randomBytes(3).toString("hex")}`,
        step_number: toolCalls.length + 1,
        tool_name: fc.name as AgentToolCallRecord["tool_name"],
        arguments: args,
        result_summary: summary,
        raw_result: resultObj,
        duration_ms: Math.max(3, Date.now() - t0),
        status,
      });

      responseParts.push({
        functionResponse: {
          id: fc.id,
          name: fc.name,
          response: { result: resultObj },
        },
      });
    }

    contents.push({ role: "user", parts: responseParts });
  }

  return { outputText: lastText };
}

async function executeGeminiToolCallingLoop(params: {
  apiKey: string;
  goal: string;
  constraints: ParsedTripConstraints;
  toolCalls: AgentToolCallRecord[];
}): Promise<{ outputText: string | null }> {
  const { apiKey, goal, constraints, toolCalls } = params;
  const ai = new GoogleGenAI({ apiKey });

  const todayStr = toISODate(new Date());
  const systemInstruction = `Kamu adalah Agent Orchestrator ONE TRIV, marketplace open trip Indonesia.
Hari ini tanggal ${todayStr}.
Aturan ketat sesuai arsitektur ONE TRIV:
1. Kamu HANYA memiliki fungsi baca: search_trips, check_availability, get_weather_forecast, calculate_price.
2. JANGAN pernah menebak harga, sisa kuota, atau cuaca tanpa memanggil fungsi tersebut.
3. Urutan kerja: panggil search_trips -> check_availability -> get_weather_forecast -> calculate_price.
4. Jika tidak ada paket yang memenuhi seluruh batasan (misal total harga melebihi anggaran pengguna), sampaikan secara jujur dan tawarkan pelonggaran batasan, JANGAN mengarang paket.
5. Jangan pernah mengklaim slot sudah ditahan atau dipesan; keputusan tetap berada di Approval Gate pengguna.`;

  const history: Interactions.Step[] = [
    {
      type: "user_input",
      content: [
        {
          type: "text",
          text: `Tujuan pengguna: "${goal}"\nEkstraksi awal sistem: ${JSON.stringify(constraints)}`,
        },
      ],
    },
  ];

  let lastOutputText: string | null = null;

  for (let round = 0; round < 5; round++) {
    const response = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: systemInstruction,
      input: history,
      tools: GEMINI_READONLY_TOOLS,
    });

    const steps = response.steps || [];
    history.push(...steps);
    if (response.output_text) {
      lastOutputText = response.output_text;
    }

    const fnCalls = steps.filter((s) => s.type === "function_call");
    if (fnCalls.length === 0) {
      break;
    }

    for (const fc of fnCalls) {
      if (fc.type !== "function_call" || !fc.name || !fc.id) continue;
      const args = (fc.arguments || {}) as Record<string, unknown>;
      const t0 = Date.now();
      let resultObj: unknown = null;
      let summary = "";
      let status: "SUCCESS" | "WARNING" = "SUCCESS";

      if (fc.name === "search_trips") {
        const res = toolSearchTrips({
          destination: args.destination ? String(args.destination) : undefined,
          duration_days: args.duration_days ? Number(args.duration_days) : undefined,
          priority_activity: args.priority_activity
            ? String(args.priority_activity)
            : undefined,
          max_price_per_pax: args.max_price_per_pax
            ? Number(args.max_price_per_pax)
            : undefined,
        });
        resultObj = res;
        summary =
          res.count > 0
            ? `Ditemukan ${res.count} paket: ${res.trips.map((t) => t.title).join(", ")}.`
            : "Tidak ditemukan paket dengan filter tersebut.";
        if (res.count === 0) status = "WARNING";
      } else if (fc.name === "check_availability") {
        const res = toolCheckAvailability({
          trip_id: String(args.trip_id),
          required_pax: Number(args.required_pax || constraints.pax_count || 1),
          target_start_date: args.target_start_date
            ? String(args.target_start_date)
            : undefined,
          target_end_date: args.target_end_date
            ? String(args.target_end_date)
            : undefined,
        });
        resultObj = res;
        summary = res.has_sufficient_quota
          ? `${res.available_schedules.length} jadwal tersedia (terdekat ${res.available_schedules[0].start_date}, sisa ${res.available_schedules[0].available_quota} kuota).`
          : `Tidak ada jadwal dengan sisa kuota >= ${res.required_pax} peserta.`;
        if (!res.has_sufficient_quota) status = "WARNING";
      } else if (fc.name === "get_weather_forecast") {
        const res = await toolGetWeatherForecast({
          destination: String(args.destination || "Indonesia"),
          latitude: Number(args.latitude || -8.5),
          longitude: Number(args.longitude || 115.5),
          target_date: String(args.target_date),
          duration_days: args.duration_days ? Number(args.duration_days) : 3,
        });
        resultObj = res;
        summary = res.summary;
        if (!res.within_16_days) status = "WARNING";
      } else if (fc.name === "calculate_price") {
        const res = toolCalculatePrice({
          trip_id: String(args.trip_id),
          schedule_id: String(args.schedule_id),
          pax_count: Number(args.pax_count || constraints.pax_count || 1),
          budget_limit:
            args.budget_limit !== undefined
              ? Number(args.budget_limit)
              : constraints.max_budget_total,
        });
        resultObj = res;
        summary = `Total ${formatRupiah(res.total_price)} untuk ${res.pax_count} pax (${
          res.within_budget ? "sesuai anggaran" : "melebihi anggaran"
        }).`;
        if (!res.within_budget) status = "WARNING";
      }

      toolCalls.push({
        id: `tc-${crypto.randomBytes(3).toString("hex")}`,
        step_number: toolCalls.length + 1,
        tool_name: fc.name as AgentToolCallRecord["tool_name"],
        arguments: args,
        result_summary: summary,
        raw_result: resultObj,
        duration_ms: Math.max(3, Date.now() - t0),
        status,
      });

      history.push({
        type: "function_result",
        name: fc.name,
        call_id: fc.id,
        result: JSON.stringify(resultObj),
      });
    }
  }

  return { outputText: lastOutputText };
}

async function buildVerifiedRecommendationAndSave(params: {
  logId: string;
  userId: string;
  goal: string;
  constraints: ParsedTripConstraints;
  existingToolCalls: AgentToolCallRecord[];
  engineMode: string;
  geminiSummaryNote: string | null;
  nowIso: string;
}): Promise<AgentLogRecord> {
  const {
    logId,
    userId,
    goal,
    constraints,
    existingToolCalls,
    engineMode,
    geminiSummaryNote,
    nowIso,
  } = params;

  const paxCount = constraints.pax_count || 1;
  const toolCalls = [...existingToolCalls];

  // Step 1: search_trips (jika belum ada dari Gemini loop)
  let searchResult = toolSearchTrips({
    destination: constraints.destination ?? undefined,
    duration_days: constraints.duration_days ?? undefined,
    priority_activity: constraints.priority_activities?.[0],
  });

  if (!toolCalls.some((c) => c.tool_name === "search_trips")) {
    const t0 = Date.now();
    toolCalls.push({
      id: `tc-${crypto.randomBytes(3).toString("hex")}`,
      step_number: toolCalls.length + 1,
      tool_name: "search_trips",
      arguments: {
        ...(constraints.destination ? { destination: constraints.destination } : {}),
        ...(constraints.duration_days ? { duration_days: constraints.duration_days } : {}),
        ...(constraints.priority_activities?.[0]
          ? { priority_activity: constraints.priority_activities[0] }
          : {}),
      },
      result_summary:
        searchResult.count > 0
          ? `Ditemukan ${searchResult.count} paket: ${searchResult.trips
              .map((t) => `${t.title} (${formatRupiah(t.price_per_pax)}/pax)`)
              .join("; ")}.`
          : "Tidak ditemukan paket open trip yang persis cocok dengan kombinasi destinasi & durasi.",
      raw_result: searchResult,
      duration_ms: Math.max(4, Date.now() - t0),
      status: searchResult.count > 0 ? "SUCCESS" : "WARNING",
    });
  }

  // Jika pencarian dengan durasi ketat kosong tetapi destinasi ada, cek seluruh durasi pada destinasi tsb untuk saran pelonggaran
  let relaxedByDuration = false;
  if (searchResult.count === 0 && constraints.destination) {
    const broader = toolSearchTrips({ destination: constraints.destination });
    if (broader.count > 0) {
      relaxedByDuration = true;
      searchResult = broader;
      toolCalls.push({
        id: `tc-${crypto.randomBytes(3).toString("hex")}`,
        step_number: toolCalls.length + 1,
        tool_name: "search_trips",
        arguments: { destination: constraints.destination, note: "cek_durasi_alternatif" },
        result_summary: `Ditemukan ${broader.count} paket di ${constraints.destination} dengan durasi berbeda sebagai opsi pelonggaran.`,
        raw_result: broader,
        duration_ms: 5,
        status: "WARNING",
      });
    }
  }

  // Evaluasi kandidat paket terbaik (prioritaskan yang masuk anggaran & kuota cukup & rating tertinggi)
  interface EvaluatedCandidate {
    tripId: string;
    scheduleId: string;
    withinBudget: boolean;
    exactDuration: boolean;
    totalPrice: number;
    rating: number;
    activityMatches: number;
  }

  const evaluated: EvaluatedCandidate[] = [];

  for (const t of searchResult.trips) {
    const t0Avail = Date.now();
    const avail = toolCheckAvailability({
      trip_id: t.id,
      required_pax: paxCount,
      target_start_date: constraints.target_start_date ?? undefined,
      target_end_date: constraints.target_end_date ?? undefined,
    });

    if (
      !existingToolCalls.some(
        (c) => c.tool_name === "check_availability" && c.arguments.trip_id === t.id
      )
    ) {
      toolCalls.push({
        id: `tc-${crypto.randomBytes(3).toString("hex")}`,
        step_number: toolCalls.length + 1,
        tool_name: "check_availability",
        arguments: {
          trip_id: t.id,
          required_pax: paxCount,
          ...(constraints.target_start_date
            ? { target_start_date: constraints.target_start_date }
            : {}),
          ...(constraints.target_end_date
            ? { target_end_date: constraints.target_end_date }
            : {}),
        },
        result_summary: avail.has_sufficient_quota
          ? `Tersedia ${avail.available_schedules.length} jadwal. Terdekat: ${avail.available_schedules[0].start_date} (sisa kuota ${avail.available_schedules[0].available_quota} slot).`
          : `Kuota tidak mencukupi untuk ${paxCount} peserta.`,
        raw_result: avail,
        duration_ms: Math.max(3, Date.now() - t0Avail),
        status: avail.has_sufficient_quota ? "SUCCESS" : "WARNING",
      });
    }

    if (!avail.has_sufficient_quota) continue;

    const chosenSchedule = avail.available_schedules[0];
    const t0Price = Date.now();
    const pricing = toolCalculatePrice({
      trip_id: t.id,
      schedule_id: chosenSchedule.id,
      pax_count: paxCount,
      budget_limit: constraints.max_budget_total,
    });

    if (
      !existingToolCalls.some(
        (c) => c.tool_name === "calculate_price" && c.arguments.trip_id === t.id
      )
    ) {
      toolCalls.push({
        id: `tc-${crypto.randomBytes(3).toString("hex")}`,
        step_number: toolCalls.length + 1,
        tool_name: "calculate_price",
        arguments: {
          trip_id: t.id,
          schedule_id: chosenSchedule.id,
          pax_count: paxCount,
          ...(constraints.max_budget_total
            ? { budget_limit: constraints.max_budget_total }
            : {}),
        },
        result_summary: `Subtotal ${formatRupiah(pricing.subtotal_trip)} + Biaya Layanan ${formatRupiah(
          pricing.service_fee_total
        )} = Total ${formatRupiah(pricing.total_price)} (${
          pricing.within_budget
            ? constraints.max_budget_total
              ? `Hemat ${formatRupiah(pricing.budget_difference || 0)} dari batas anggaran`
              : "Terhitung sistem"
            : `Melebihi anggaran sebesar ${formatRupiah(Math.abs(pricing.budget_difference || 0))}`
        }).`,
        raw_result: pricing,
        duration_ms: Math.max(2, Date.now() - t0Price),
        status: pricing.within_budget ? "SUCCESS" : "WARNING",
      });
    }

    const actMatches = (constraints.priority_activities || []).filter((pa) =>
      t.activities.some((a) => a.toLowerCase().includes(pa.toLowerCase()))
    ).length;

    const exactDuration =
      !constraints.duration_days || t.duration_days === constraints.duration_days;

    evaluated.push({
      tripId: t.id,
      scheduleId: chosenSchedule.id,
      withinBudget: pricing.within_budget,
      exactDuration: exactDuration && !relaxedByDuration,
      totalPrice: pricing.total_price,
      rating: t.rating,
      activityMatches: actMatches,
    });
  }

  // Sortir kandidat: utamakan yang memenuhi seluruh batasan (withinBudget & exactDuration), lalu kecocokan aktivitas & rating
  evaluated.sort((a, b) => {
    if (a.withinBudget !== b.withinBudget) return a.withinBudget ? -1 : 1;
    if (a.exactDuration !== b.exactDuration) return a.exactDuration ? -1 : 1;
    if (a.activityMatches !== b.activityMatches) return b.activityMatches - a.activityMatches;
    return b.rating - a.rating;
  });

  const validCandidates = evaluated.filter((c) => c.withinBudget && c.exactDuration);

  // D.2 Proposal: "Jika tidak ada paket yang memenuhi batasan, agen menyampaikannya dan menawarkan pelonggaran, bukan mengarang paket."
  if (validCandidates.length === 0) {
    const relaxationSuggestions: string[] = [];
    const closestCandidate = evaluated[0];

    if (closestCandidate) {
      const closestTrip = getTripById(closestCandidate.tripId);
      if (closestTrip && !closestCandidate.withinBudget && constraints.max_budget_total) {
        const roundedUp = Math.ceil(closestCandidate.totalPrice / 100000) * 100000;
        relaxationSuggestions.push(
          `Carikan open trip ${closestTrip.destination} ${closestTrip.duration_days} hari ${closestTrip.duration_nights} malam untuk ${paxCount} orang, anggaran maksimal ${formatRupiah(roundedUp)}`
        );
      }
      if (closestTrip && !closestCandidate.exactDuration) {
        relaxationSuggestions.push(
          `Carikan open trip ${closestTrip.destination} ${closestTrip.duration_days} hari ${closestTrip.duration_nights} malam untuk ${paxCount} orang${
            constraints.max_budget_total
              ? `, anggaran maksimal ${formatRupiah(constraints.max_budget_total)}`
              : ""
          }`
        );
      }
    }

    // Cari paket destinasi lain di database yang BENAR-BENAR masuk dalam anggaran pengguna
    if (constraints.max_budget_total) {
      const allOpen = listTrips();
      for (const alt of allOpen) {
        const altTotal =
          (alt.price_per_pax + alt.service_fee_per_pax) * paxCount;
        if (
          altTotal <= constraints.max_budget_total &&
          (!constraints.destination || alt.destination !== constraints.destination)
        ) {
          relaxationSuggestions.push(
            `Carikan open trip ${alt.destination} ${alt.duration_days} hari ${alt.duration_nights} malam untuk ${paxCount} orang, anggaran maksimal ${formatRupiah(
              constraints.max_budget_total
            )}, prioritas ${alt.activities[0] || "snorkeling"}`
          );
          if (relaxationSuggestions.length >= 3) break;
        }
      }
    }

    if (relaxationSuggestions.length === 0) {
      relaxationSuggestions.push(
        `Carikan open trip Bali 3 hari 2 malam untuk ${paxCount} orang, prioritas snorkeling`,
        `Carikan open trip Karimunjawa 3 hari 2 malam untuk ${paxCount} orang, prioritas snorkeling`
      );
    }

    const taskPlan: AgentTaskStep[] = [
      {
        id: "step-1",
        label: "Pemecahan tujuan & pencarian katalog database (search_trips)",
        status: "DONE",
        detail: `Memeriksa paket sesuai tujuan "${goal}".`,
      },
      {
        id: "step-2",
        label: "Validasi kuota jadwal & kalkulasi total harga sistem",
        status: "DONE",
        detail: "Tidak ditemukan paket yang memenuhi seluruh batasan secara bersamaan.",
      },
      {
        id: "step-3",
        label: "Menyusun opsi pelonggaran batasan (tanpa mengarang paket)",
        status: "DONE",
        detail: `Menawarkan ${relaxationSuggestions.length} opsi pelonggaran berbasis data nyata di katalog.`,
      },
    ];

    const closestNote = closestCandidate
      ? (() => {
          const ct = getTripById(closestCandidate.tripId);
          return ct
            ? ` Paket terdekat di database adalah **${ct.title}** (${ct.duration_days}H${ct.duration_nights}M) dengan total terhitung sistem **${formatRupiah(
                closestCandidate.totalPrice
              )}** untuk ${paxCount} peserta.`
            : "";
        })()
      : "";

    const assistantMessage = `Berdasarkan pemeriksaan basis data ONE TRIV, **tidak ada paket open trip yang memenuhi seluruh batasan Anda secara bersamaan**${
      constraints.max_budget_total
        ? ` (khususnya batas anggaran total ${formatRupiah(constraints.max_budget_total)} untuk ${paxCount} peserta)`
        : ""
    }.${closestNote} Sesuai prinsip keandalan data ONE TRIV, saya tidak mengarang paket di luar katalog mitra dan menyarankan **pelonggaran batasan** berikut:`;

    const record: AgentLogRecord = {
      id: logId,
      user_id: userId,
      user_goal: goal,
      parsed_constraints: constraints,
      task_plan: taskPlan,
      tool_calls: toolCalls,
      assistant_message: assistantMessage,
      clarification_questions: [],
      relaxation_suggestions: relaxationSuggestions,
      recommendation: null,
      offer_token: null,
      status: "NO_EXACT_MATCH",
      engine_mode: engineMode,
      created_at: nowIso,
      updated_at: nowIso,
    };

    return saveAgentLog(record);
  }

  // Ambil kandidat terbaik yang lolos seluruh batasan!
  const winner = validCandidates[0];
  const winnerTrip = getTripById(winner.tripId)!;
  const winnerSchedule = getScheduleById(winner.scheduleId)!;
  const winnerPricing = toolCalculatePrice({
    trip_id: winnerTrip.id,
    schedule_id: winnerSchedule.id,
    pax_count: paxCount,
    budget_limit: constraints.max_budget_total,
  });

  // Panggil get_weather_forecast untuk jadwal kandidat pemenang
  const t0Weather = Date.now();
  const winnerWeather = await toolGetWeatherForecast({
    destination: winnerTrip.destination,
    latitude: winnerTrip.latitude,
    longitude: winnerTrip.longitude,
    target_date: winnerSchedule.start_date,
    duration_days: winnerTrip.duration_days,
  });

  if (
    !existingToolCalls.some(
      (c) =>
        c.tool_name === "get_weather_forecast" &&
        c.arguments.target_date === winnerSchedule.start_date
    )
  ) {
    toolCalls.push({
      id: `tc-${crypto.randomBytes(3).toString("hex")}`,
      step_number: toolCalls.length + 1,
      tool_name: "get_weather_forecast",
      arguments: {
        destination: winnerTrip.destination,
        latitude: winnerTrip.latitude,
        longitude: winnerTrip.longitude,
        target_date: winnerSchedule.start_date,
        duration_days: winnerTrip.duration_days,
      },
      result_summary: winnerWeather.summary,
      raw_result: winnerWeather,
      duration_ms: Math.max(8, Date.now() - t0Weather),
      status: winnerWeather.within_16_days ? "SUCCESS" : "WARNING",
    });
  }

  // Urutkan ulang step_number agar rapi
  toolCalls.forEach((tc, idx) => {
    tc.step_number = idx + 1;
  });

  const offerToken = `OFR-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const constraintChecks: AgentRecommendation["constraint_checks"] = [
    {
      label: "Destinasi & Durasi",
      passed: true,
      detail: `${winnerTrip.destination} (${winnerTrip.island_region}) • ${winnerTrip.duration_days}H${winnerTrip.duration_nights}M`,
    },
    {
      label: "Ketersediaan Kuota Mitra",
      passed: winnerSchedule.available_quota >= paxCount,
      detail: `Tersisa ${winnerSchedule.available_quota} dari ${winnerSchedule.quota_total} kuota untuk ${paxCount} peserta (${winnerSchedule.start_date})`,
    },
    {
      label: "Validasi Anggaran Sistem",
      passed: winnerPricing.within_budget,
      detail: constraints.max_budget_total
        ? `${formatRupiah(winnerPricing.total_price)} <= batas ${formatRupiah(
            constraints.max_budget_total
          )} (hemat ${formatRupiah(winnerPricing.budget_difference || 0)})`
        : `Total terverifikasi ${formatRupiah(winnerPricing.total_price)} (${paxCount} peserta)`,
    },
    {
      label: "Prakiraan Cuaca (Batas 16 Hari)",
      passed: winnerWeather.within_16_days,
      detail: winnerWeather.within_16_days
        ? winnerWeather.summary
        : `H-${winnerWeather.days_until_departure} (>16 hari): prakiraan belum ditampilkan sesuai batasan sistem`,
    },
  ];

  const matchReasons: string[] = [
    `Dikelola mitra terverifikasi ${winnerTrip.partner_name} (rating ${winnerTrip.rating}/5.0)`,
    `Mencakup aktivitas: ${winnerTrip.activities.join(", ")}`,
    `Kuota dibaca langsung dari database (${winnerSchedule.available_quota} slot tersedia pada ${winnerSchedule.start_date})`,
  ];

  const alternativeOffers = validCandidates.slice(1, 3).map((alt) => {
    const at = getTripById(alt.tripId)!;
    const asch = getScheduleById(alt.scheduleId)!;
    return {
      trip_id: at.id,
      trip_title: at.title,
      destination: at.destination,
      duration_label: `${at.duration_days}H${at.duration_nights}M`,
      schedule_id: asch.id,
      start_date: asch.start_date,
      available_quota: asch.available_quota,
      total_price: alt.totalPrice,
      note: `Sisa ${asch.available_quota} slot • ${formatRupiah(alt.totalPrice)} total`,
    };
  });

  const recommendation: AgentRecommendation = {
    offer_token: offerToken,
    trip: winnerTrip,
    schedule: winnerSchedule,
    pax_count: paxCount,
    pricing: winnerPricing,
    weather: winnerWeather,
    match_reasons: matchReasons,
    constraint_checks: constraintChecks,
    alternative_offers: alternativeOffers,
  };

  const taskPlan: AgentTaskStep[] = [
    {
      id: "step-1",
      label: "Pencarian katalog open trip (search_trips)",
      status: "DONE",
      detail: `Menyeleksi paket di ${winnerTrip.destination} sesuai durasi & aktivitas prioritas.`,
    },
    {
      id: "step-2",
      label: "Pemeriksaan jadwal & sisa kuota database (check_availability)",
      status: "DONE",
      detail: `Memastikan jadwal ${winnerSchedule.start_date} memiliki >= ${paxCount} slot tersedia.`,
    },
    {
      id: "step-3",
      label: "Pemeriksaan cuaca Open-Meteo jangkauan <=16 hari (get_weather_forecast)",
      status: "DONE",
      detail: winnerWeather.summary,
    },
    {
      id: "step-4",
      label: "Kalkulasi biaya eksak & validasi anggaran (calculate_price)",
      status: "DONE",
      detail: `Total ${formatRupiah(winnerPricing.total_price)} untuk ${paxCount} peserta.`,
    },
    {
      id: "step-5",
      label: "Menunggu keputusan wisatawan pada Approval Gate",
      status: "PENDING",
      detail: `Token penawaran tunggal ${offerToken} siap disetujui, disesuaikan, atau ditolak.`,
    },
  ];

  const assistantMessage =
    geminiSummaryNote ||
    `Saya telah memeriksa katalog database, ketersediaan kuota mitra, prakiraan cuaca Open-Meteo, dan menghitung rincian biaya secara eksak. Rekomendasi terbaik untuk Anda adalah **${winnerTrip.title}** (${winnerTrip.duration_days}H${winnerTrip.duration_nights}M) keberangkatan **${winnerSchedule.start_date}** dengan total **${formatRupiah(
      winnerPricing.total_price
    )}** untuk **${paxCount} peserta**. Belum ada slot yang ditahan—silakan tinjau kartu **Approval Gate** di bawah untuk menyetujui dan menahan slot.`;

  const record: AgentLogRecord = {
    id: logId,
    user_id: userId,
    user_goal: goal,
    parsed_constraints: constraints,
    task_plan: taskPlan,
    tool_calls: toolCalls,
    assistant_message: assistantMessage,
    clarification_questions: [],
    relaxation_suggestions: [],
    recommendation,
    offer_token: offerToken,
    status: "AWAITING_APPROVAL",
    engine_mode: engineMode,
    created_at: nowIso,
    updated_at: nowIso,
  };

  return saveAgentLog(record);
}
