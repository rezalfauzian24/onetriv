export type UserRole = "TRAVELER" | "PARTNER" | "ADMIN";
export type PartnerApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  partner_id: string | null;
  partner_name?: string | null;
  partner_city?: string | null;
  partner_whatsapp?: string | null;
  partner_approval_status?: PartnerApprovalStatus | null;
  avatar_url: string;
}

export interface Partner {
  id: string;
  name: string;
  slug: string;
  city: string;
  rating: number;
  verified: boolean;
  approval_status: PartnerApprovalStatus;
  owner_name?: string;
  owner_email?: string;
  contact_whatsapp: string;
  description: string;
  created_at?: string;
}

export interface ItineraryDay {
  day: number;
  title: string;
  highlights: string[];
}

export interface Trip {
  id: string;
  partner_id: string;
  partner_name?: string;
  partner_city?: string;
  partner_verified?: boolean;
  title: string;
  slug: string;
  destination: string;
  island_region: string;
  province: string;
  duration_days: number;
  duration_nights: number;
  price_per_pax: number;
  service_fee_per_pax: number;
  category: string;
  activities: string[];
  includes: string[];
  itinerary: ItineraryDay[];
  meeting_point: string;
  latitude: number;
  longitude: number;
  hero_image: string;
  gallery: string[];
  rating: number;
  review_count: number;
  featured: boolean;
  active: boolean;
  description: string;
  next_schedule?: Schedule;
  schedules?: Schedule[];
}

export interface Schedule {
  id: string;
  trip_id: string;
  start_date: string;
  end_date: string;
  quota_total: number;
  quota_booked: number;
  quota_held: number;
  available_quota: number;
  price_override: number | null;
  status: "OPEN" | "FULL" | "CLOSED";
}

export interface DailyWeatherItem {
  date: string;
  label: string;
  temp_max: number;
  temp_min: number;
  weather_code: number;
  condition: string;
  precipitation_prob: number;
  icon: "sunny" | "partly-cloudy" | "cloudy" | "rain" | "storm";
}

export interface WeatherForecastResult {
  available: boolean;
  within_16_days: boolean;
  days_until_departure: number;
  destination: string;
  latitude: number;
  longitude: number;
  target_date: string;
  source: "open-meteo-live" | "open-meteo-fallback" | "out-of-range-16d";
  summary: string;
  current_temp?: number;
  current_condition?: string;
  suitability_note?: string;
  daily: DailyWeatherItem[];
}

export interface PriceBreakdownResult {
  trip_id: string;
  trip_title: string;
  schedule_id: string;
  pax_count: number;
  unit_price: number;
  subtotal_trip: number;
  service_fee_per_pax: number;
  service_fee_total: number;
  total_price: number;
  budget_limit: number | null;
  within_budget: boolean;
  budget_difference: number | null;
  currency: "IDR";
}

export interface AgentToolCallRecord {
  id: string;
  step_number: number;
  tool_name:
    | "search_trips"
    | "check_availability"
    | "get_weather_forecast"
    | "calculate_price";
  arguments: Record<string, unknown>;
  result_summary: string;
  raw_result: unknown;
  duration_ms: number;
  status: "SUCCESS" | "WARNING";
}

export interface AgentTaskStep {
  id: string;
  label: string;
  status: "DONE" | "PENDING" | "SKIPPED";
  detail: string;
}

export interface ParsedTripConstraints {
  destination?: string | null;
  duration_days?: number | null;
  duration_nights?: number | null;
  pax_count?: number | null;
  max_budget_total?: number | null;
  date_preference?: string | null;
  target_start_date?: string | null;
  target_end_date?: string | null;
  priority_activities?: string[];
}

export interface AgentRecommendation {
  offer_token: string;
  trip: Trip;
  schedule: Schedule;
  pax_count: number;
  pricing: PriceBreakdownResult;
  weather: WeatherForecastResult;
  match_reasons: string[];
  constraint_checks: {
    label: string;
    passed: boolean;
    detail: string;
  }[];
  alternative_offers?: {
    trip_id: string;
    trip_title: string;
    destination: string;
    duration_label: string;
    schedule_id: string;
    start_date: string;
    available_quota: number;
    total_price: number;
    note: string;
  }[];
}

export type AgentLogStatus =
  | "NEEDS_CLARIFICATION"
  | "NO_EXACT_MATCH"
  | "AWAITING_APPROVAL"
  | "APPROVED_SLOT_HELD"
  | "ADJUSTED"
  | "REJECTED";

export interface AgentLogRecord {
  id: string;
  user_id: string;
  user_goal: string;
  parsed_constraints: ParsedTripConstraints;
  task_plan: AgentTaskStep[];
  tool_calls: AgentToolCallRecord[];
  assistant_message: string;
  clarification_questions?: string[];
  relaxation_suggestions?: string[];
  recommendation: AgentRecommendation | null;
  offer_token: string | null;
  status: AgentLogStatus;
  engine_mode: string;
  created_at: string;
  updated_at: string;
}

export type BookingStatus =
  | "SLOT_HELD"
  | "WAITING_PARTNER_CONFIRMATION"
  | "CONFIRMED"
  | "REJECTED_BY_PARTNER"
  | "CANCELLED"
  | "EXPIRED";

export type PaymentStatus =
  | "UNPAID"
  | "PENDING_SANDBOX"
  | "PAID_SANDBOX"
  | "REFUNDED_SANDBOX";

export interface BookingRecord {
  id: string;
  booking_code: string;
  user_id: string;
  user_name?: string;
  partner_id: string;
  partner_name?: string;
  trip_id: string;
  trip_title?: string;
  trip_destination?: string;
  trip_hero_image?: string;
  trip_duration_days?: number;
  trip_duration_nights?: number;
  trip_meeting_point?: string;
  schedule_id: string;
  start_date?: string;
  end_date?: string;
  agent_log_id: string | null;
  offer_token: string | null;
  pax_count: number;
  unit_price: number;
  service_fee_total: number;
  total_price: number;
  contact_name: string;
  contact_phone: string;
  notes: string | null;
  booking_status: BookingStatus;
  payment_status: PaymentStatus;
  payment_method: string | null;
  midtrans_order_id: string;
  midtrans_snap_token: string;
  hold_expires_at: string | null;
  weather_snapshot: WeatherForecastResult | null;
  created_at: string;
  updated_at: string;
}
