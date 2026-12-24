-- ============================================================================
-- ONE TRIV — PostgreSQL / Supabase Schema
-- Sesuai Gambar 1 Proposal: trips, schedules, bookings, agent_logs (+ partners & users)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL DEFAULT 'demo123',
  role TEXT NOT NULL CHECK (role IN ('TRAVELER', 'PARTNER', 'ADMIN')),
  partner_id TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS partners (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  city TEXT NOT NULL,
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.80,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  approval_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  contact_whatsapp TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  destination TEXT NOT NULL,
  island_region TEXT NOT NULL,
  province TEXT NOT NULL,
  duration_days INT NOT NULL,
  duration_nights INT NOT NULL,
  price_per_pax BIGINT NOT NULL,
  service_fee_per_pax BIGINT NOT NULL DEFAULT 35000,
  category TEXT NOT NULL,
  activities JSONB NOT NULL DEFAULT '[]'::jsonb,
  includes JSONB NOT NULL DEFAULT '[]'::jsonb,
  itinerary JSONB NOT NULL DEFAULT '[]'::jsonb,
  meeting_point TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  hero_image TEXT NOT NULL,
  gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.90,
  review_count INT NOT NULL DEFAULT 0,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  quota_total INT NOT NULL CHECK (quota_total >= 1),
  quota_booked INT NOT NULL DEFAULT 0 CHECK (quota_booked >= 0),
  quota_held INT NOT NULL DEFAULT 0 CHECK (quota_held >= 0),
  price_override BIGINT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'FULL', 'CLOSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  user_goal TEXT NOT NULL,
  parsed_constraints JSONB NOT NULL DEFAULT '{}'::jsonb,
  task_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  tool_calls JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendation JSONB,
  offer_token TEXT UNIQUE,
  status TEXT NOT NULL CHECK (
    status IN (
      'NEEDS_CLARIFICATION',
      'NO_EXACT_MATCH',
      'AWAITING_APPROVAL',
      'APPROVED_SLOT_HELD',
      'ADJUSTED',
      'REJECTED'
    )
  ),
  engine_mode TEXT NOT NULL DEFAULT 'gemini-helium',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_code TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  partner_id TEXT NOT NULL REFERENCES partners(id),
  trip_id TEXT NOT NULL REFERENCES trips(id),
  schedule_id TEXT NOT NULL REFERENCES schedules(id),
  agent_log_id TEXT REFERENCES agent_logs(id),
  offer_token TEXT,
  pax_count INT NOT NULL CHECK (pax_count >= 1),
  unit_price BIGINT NOT NULL,
  service_fee_total BIGINT NOT NULL,
  total_price BIGINT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  notes TEXT,
  booking_status TEXT NOT NULL CHECK (
    booking_status IN (
      'SLOT_HELD',
      'WAITING_PARTNER_CONFIRMATION',
      'CONFIRMED',
      'REJECTED_BY_PARTNER',
      'CANCELLED',
      'EXPIRED'
    )
  ),
  payment_status TEXT NOT NULL CHECK (
    payment_status IN ('UNPAID', 'PENDING_SANDBOX', 'PAID_SANDBOX', 'REFUNDED_SANDBOX')
  ),
  payment_method TEXT,
  midtrans_order_id TEXT UNIQUE,
  midtrans_snap_token TEXT,
  hold_expires_at TIMESTAMPTZ,
  weather_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trips_destination ON trips(destination);
CREATE INDEX IF NOT EXISTS idx_schedules_trip_date ON schedules(trip_id, start_date);
CREATE INDEX IF NOT EXISTS idx_bookings_partner ON bookings(partner_id);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_user ON agent_logs(user_id);
