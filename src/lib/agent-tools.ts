import { getScheduleById, getSchedulesForTrip, getTripById, listTrips } from "./db";
import {
  PriceBreakdownResult,
  Schedule,
  Trip,
  WeatherForecastResult,
} from "./types";
import { getWeatherForecast } from "./weather";

export interface SearchTripsToolArgs {
  destination?: string;
  duration_days?: number;
  priority_activity?: string;
  max_price_per_pax?: number;
  keyword?: string;
}

export interface SearchTripsToolOutput {
  count: number;
  trips: {
    id: string;
    title: string;
    destination: string;
    island_region: string;
    partner_name: string;
    duration_days: number;
    duration_nights: number;
    price_per_pax: number;
    service_fee_per_pax: number;
    activities: string[];
    latitude: number;
    longitude: number;
    rating: number;
  }[];
}

/**
 * READ-ONLY TOOL 1: search_trips
 */
export function toolSearchTrips(args: SearchTripsToolArgs): SearchTripsToolOutput {
  let results: Trip[] = listTrips({
    destination: args.destination,
    durationDays: args.duration_days,
    maxPricePerPax: args.max_price_per_pax,
    query: args.keyword,
  });

  if (args.priority_activity) {
    const act = args.priority_activity.toLowerCase();
    const filteredByActivity = results.filter(
      (t) =>
        t.activities.some((a) => a.toLowerCase().includes(act)) ||
        t.description.toLowerCase().includes(act) ||
        t.category.toLowerCase().includes(act)
    );
    if (filteredByActivity.length > 0) {
      results = filteredByActivity;
    }
  }

  return {
    count: results.length,
    trips: results.map((t) => ({
      id: t.id,
      title: t.title,
      destination: t.destination,
      island_region: t.island_region,
      partner_name: t.partner_name || "Mitra Resmi ONE TRIV",
      duration_days: t.duration_days,
      duration_nights: t.duration_nights,
      price_per_pax: t.price_per_pax,
      service_fee_per_pax: t.service_fee_per_pax,
      activities: t.activities,
      latitude: t.latitude,
      longitude: t.longitude,
      rating: t.rating,
    })),
  };
}

export interface CheckAvailabilityToolArgs {
  trip_id: string;
  required_pax: number;
  target_start_date?: string;
  target_end_date?: string;
}

export interface CheckAvailabilityToolOutput {
  trip_id: string;
  trip_title: string;
  required_pax: number;
  available_schedules: Schedule[];
  has_sufficient_quota: boolean;
}

/**
 * READ-ONLY TOOL 2: check_availability
 */
export function toolCheckAvailability(
  args: CheckAvailabilityToolArgs
): CheckAvailabilityToolOutput {
  const trip = getTripById(args.trip_id);
  if (!trip) {
    return {
      trip_id: args.trip_id,
      trip_title: "Unknown Trip",
      required_pax: args.required_pax,
      available_schedules: [],
      has_sufficient_quota: false,
    };
  }

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;

  const allSchedules = getSchedulesForTrip(args.trip_id);
  let matching = allSchedules.filter(
    (s) =>
      s.status === "OPEN" &&
      s.available_quota >= args.required_pax &&
      s.start_date >= todayIso
  );

  if (args.target_start_date) {
    const startFiltered = matching.filter(
      (s) => s.start_date >= args.target_start_date!
    );
    if (startFiltered.length > 0) {
      matching = startFiltered;
    }
  }
  if (args.target_end_date) {
    const rangeFiltered = matching.filter(
      (s) => s.start_date <= args.target_end_date!
    );
    if (rangeFiltered.length > 0) {
      matching = rangeFiltered;
    }
  }

  return {
    trip_id: trip.id,
    trip_title: trip.title,
    required_pax: args.required_pax,
    available_schedules: matching,
    has_sufficient_quota: matching.length > 0,
  };
}

export interface GetWeatherToolArgs {
  destination: string;
  latitude: number;
  longitude: number;
  target_date: string;
  duration_days?: number;
}

/**
 * READ-ONLY TOOL 3: get_weather_forecast
 */
export async function toolGetWeatherForecast(
  args: GetWeatherToolArgs
): Promise<WeatherForecastResult> {
  return getWeatherForecast(args);
}

export interface CalculatePriceToolArgs {
  trip_id: string;
  schedule_id: string;
  pax_count: number;
  budget_limit?: number | null;
}

/**
 * READ-ONLY TOOL 4: calculate_price
 * Menghitung total biaya secara deterministik melalui fungsi sistem (bukan ditebak model).
 */
export function toolCalculatePrice(
  args: CalculatePriceToolArgs
): PriceBreakdownResult {
  const trip = getTripById(args.trip_id);
  const schedule = getScheduleById(args.schedule_id);
  if (!trip) {
    throw new Error(`Paket trip ${args.trip_id} tidak ditemukan di basis data.`);
  }

  const unitPrice =
    schedule?.price_override !== null && schedule?.price_override !== undefined
      ? schedule.price_override
      : trip.price_per_pax;

  const subtotalTrip = unitPrice * args.pax_count;
  const serviceFeeTotal = trip.service_fee_per_pax * args.pax_count;
  const totalPrice = subtotalTrip + serviceFeeTotal;

  const budgetLimit =
    args.budget_limit && args.budget_limit > 0 ? args.budget_limit : null;
  const withinBudget = budgetLimit !== null ? totalPrice <= budgetLimit : true;
  const budgetDifference =
    budgetLimit !== null ? budgetLimit - totalPrice : null;

  return {
    trip_id: trip.id,
    trip_title: trip.title,
    schedule_id: schedule?.id || args.schedule_id,
    pax_count: args.pax_count,
    unit_price: unitPrice,
    subtotal_trip: subtotalTrip,
    service_fee_per_pax: trip.service_fee_per_pax,
    service_fee_total: serviceFeeTotal,
    total_price: totalPrice,
    budget_limit: budgetLimit,
    within_budget: withinBudget,
    budget_difference: budgetDifference,
    currency: "IDR",
  };
}

/**
 * Definisi JSON Schema keempat tools baca untuk Gemini Interactions API (@google/genai)
 * Sesuai Tabel 2 Proposal: Agen AI TIDAK diberi fungsi tulis apa pun.
 */
export const GEMINI_READONLY_TOOLS = [
  {
    type: "function" as const,
    name: "search_trips",
    description:
      "Mencari daftar paket open trip Indonesia dari database berdasarkan destinasi, durasi hari, aktivitas prioritas, atau batas harga per orang. Fungsi baca saja.",
    parameters: {
      type: "object",
      properties: {
        destination: {
          type: "string",
          description:
            "Nama destinasi atau pulau (misal: 'Labuan Bajo', 'Bali', 'Raja Ampat', 'Bromo', 'Karimunjawa', 'Derawan')",
        },
        duration_days: {
          type: "number",
          description: "Durasi perjalanan dalam hari (misal: 1, 3, 4)",
        },
        priority_activity: {
          type: "string",
          description:
            "Aktivitas prioritas wisatawan (misal: 'snorkeling', 'trekking', 'cliff viewpoint', 'sunset beach', 'culture tour')",
        },
        max_price_per_pax: {
          type: "number",
          description: "Batas estimasi harga dasar maksimal per orang dalam Rupiah",
        },
      },
    },
  },
  {
    type: "function" as const,
    name: "check_availability",
    description:
      "Memeriksa jadwal keberangkatan dan ketersediaan sisa kuota aktual dari basis data untuk suatu paket open trip.",
    parameters: {
      type: "object",
      properties: {
        trip_id: {
          type: "string",
          description: "ID paket open trip dari hasil search_trips",
        },
        required_pax: {
          type: "number",
          description: "Jumlah peserta yang ingin memesan slot",
        },
        target_start_date: {
          type: "string",
          description: "Tanggal awal preferensi keberangkatan format YYYY-MM-DD (opsional)",
        },
        target_end_date: {
          type: "string",
          description: "Tanggal akhir preferensi keberangkatan format YYYY-MM-DD (opsional)",
        },
      },
      required: ["trip_id", "required_pax"],
    },
  },
  {
    type: "function" as const,
    name: "get_weather_forecast",
    description:
      "Memeriksa prakiraan cuaca Open-Meteo pada koordinat destinasi untuk tanggal keberangkatan (hanya tersedia untuk jangkauan <= 16 hari ke depan).",
    parameters: {
      type: "object",
      properties: {
        destination: { type: "string", description: "Nama destinasi wisata" },
        latitude: { type: "number", description: "Koordinat lintang destinasi" },
        longitude: { type: "number", description: "Koordinat bujur destinasi" },
        target_date: {
          type: "string",
          description: "Tanggal keberangkatan format YYYY-MM-DD",
        },
        duration_days: {
          type: "number",
          description: "Durasi hari open trip",
        },
      },
      required: ["destination", "latitude", "longitude", "target_date"],
    },
  },
  {
    type: "function" as const,
    name: "calculate_price",
    description:
      "Menghitung rincian total biaya open trip (harga paket x peserta + biaya layanan) dan memeriksa kepatuhan terhadap batas anggaran total pengguna.",
    parameters: {
      type: "object",
      properties: {
        trip_id: { type: "string", description: "ID paket trip" },
        schedule_id: { type: "string", description: "ID jadwal keberangkatan" },
        pax_count: { type: "number", description: "Jumlah peserta" },
        budget_limit: {
          type: "number",
          description: "Anggaran maksimal total seluruh peserta dalam Rupiah (opsional)",
        },
      },
      required: ["trip_id", "schedule_id", "pax_count"],
    },
  },
];
