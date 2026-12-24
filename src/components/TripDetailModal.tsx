"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  Check,
  CloudSun,
  MapPin,
  Star,
  Users,
  X,
} from "lucide-react";
import { createScenicFallbackSvg, formatDateID, formatIDR } from "@/lib/format";
import { BookingRecord, Trip, User, WeatherForecastResult } from "@/lib/types";

export function TripDetailModal({
  trip,
  activeUser,
  onClose,
  onAskAiWithTrip,
  onBookingHeld,
}: {
  trip: Trip | null;
  activeUser: User;
  onClose: () => void;
  onAskAiWithTrip: (prompt: string) => void;
  onBookingHeld: (booking: BookingRecord) => void;
}) {
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>("");
  const [paxCount, setPaxCount] = useState<number>(2);
  const [contactName, setContactName] = useState(activeUser.name);
  const [contactPhone, setContactPhone] = useState("0812-8877-2026");
  const [weather, setWeather] = useState<WeatherForecastResult | null>(null);
  const [holding, setHolding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (trip) {
      const firstOpen =
        trip.schedules?.find((s) => s.available_quota > 0) ||
        trip.schedules?.[0];
      setSelectedScheduleId(firstOpen?.id || "");
      setPaxCount(2);
      setErrorMsg(null);
    }
  }, [trip]);

  const selectedSchedule = trip?.schedules?.find(
    (s) => s.id === selectedScheduleId
  );

  useEffect(() => {
    if (!trip || !selectedSchedule) return;
    let cancelled = false;
    fetch(
      `/api/weather?destination=${encodeURIComponent(trip.destination)}&lat=${
        trip.latitude
      }&lng=${trip.longitude}&date=${selectedSchedule.start_date}&days=${
        trip.duration_days
      }`
    )
      .then((r) => r.json())
      .then((d: WeatherForecastResult) => {
        if (!cancelled) setWeather(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trip, selectedSchedule]);

  if (!trip) return null;

  const unitPrice = selectedSchedule?.price_override ?? trip.price_per_pax;
  const serviceFeeTotal = trip.service_fee_per_pax * paxCount;
  const totalPrice = unitPrice * paxCount + serviceFeeTotal;

  const handleDirectHold = async () => {
    if (!selectedSchedule) return;
    setHolding(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: activeUser.id,
          tripId: trip.id,
          scheduleId: selectedSchedule.id,
          paxCount,
          contactName,
          contactPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal menahan slot.");
        return;
      }
      onClose();
      onBookingHeld(data.booking);
    } finally {
      setHolding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-ink-900/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="surface-3d rounded-[34px] max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="relative h-56 w-full overflow-hidden rounded-t-[34px]">
          <img
            src={trip.hero_image}
            alt={trip.title}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src =
                createScenicFallbackSvg(trip.destination, 2);
            }}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-900/80 via-ink-900/20 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-10 h-10 rounded-full btn-3d-cream flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute bottom-4 left-6 right-6 text-white">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-3 py-1 rounded-full bg-teal-600">
                {trip.duration_days}H{trip.duration_nights}M
              </span>
              <span className="px-3 py-1 rounded-full bg-black/35 backdrop-blur-sm inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {trip.destination}
              </span>
              <span className="px-3 py-1 rounded-full bg-black/35 backdrop-blur-sm inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                {trip.rating}
              </span>
            </div>
            <h2 className="font-serif text-2xl font-bold mt-1.5">
              {trip.title}
            </h2>
          </div>
        </div>

        <div className="p-6 grid md:grid-cols-12 gap-5">
          {/* Left: Bullet Points Only (Includes & Day Highlights) */}
          <div className="md:col-span-6 space-y-4">
            <div className="surface-3d-sub rounded-2xl p-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                Poin Fasilitas
              </div>
              <ul className="space-y-1.5">
                {trip.includes.slice(0, 4).map((inc) => (
                  <li
                    key={inc}
                    className="flex items-center gap-2 text-xs font-semibold text-ink-800"
                  >
                    <Check className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                    <span className="truncate">{inc}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="surface-3d-sub rounded-2xl p-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                Itinerary Singkat
              </div>
              <div className="space-y-2">
                {trip.itinerary.map((d) => (
                  <div key={d.day} className="text-xs">
                    <span className="font-extrabold text-ink-900">
                      H{d.day}:
                    </span>{" "}
                    <span className="text-ink-600 font-medium">{d.title}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="text-xs font-semibold text-ink-500 px-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
              <span>{trip.meeting_point}</span>
            </div>
          </div>

          {/* Right: 3D Booking Box */}
          <div className="md:col-span-6 surface-3d-sub rounded-[26px] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="text-xl font-extrabold text-teal-700">
                {formatIDR(unitPrice)}
                <span className="text-xs font-medium text-ink-400">/org</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAskAiWithTrip(
                    `Carikan open trip ${trip.destination} ${trip.duration_days} hari ${trip.duration_nights} malam untuk ${paxCount} orang akhir bulan ini`
                  );
                }}
                className="btn-3d-cream px-3 py-1.5 rounded-full text-xs font-bold"
              >
                Cek di AI
              </button>
            </div>

            {/* Schedule Chips */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-ink-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-teal-600" />
                <span>Jadwal Tersedia</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(trip.schedules || []).map((sch) => {
                  const active = sch.id === selectedScheduleId;
                  return (
                    <button
                      key={sch.id}
                      type="button"
                      disabled={sch.available_quota === 0}
                      onClick={() => setSelectedScheduleId(sch.id)}
                      className={`p-2.5 rounded-xl text-left transition ${
                        active
                          ? "bg-teal-600 text-white shadow-md"
                          : "surface-3d-inset text-ink-800"
                      } disabled:opacity-40`}
                    >
                      <div className="text-xs font-bold">
                        {formatDateID(sch.start_date)}
                      </div>
                      <div
                        className={`text-[10px] font-semibold ${
                          active ? "text-teal-100" : "text-teal-700"
                        }`}
                      >
                        Sisa {sch.available_quota} slot
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Short Weather Badge */}
            {weather && (
              <div className="rounded-xl bg-teal-50 px-3 py-2 text-xs font-bold text-teal-900 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <CloudSun className="w-4 h-4 text-teal-700" />
                  <span>Cuaca H-{weather.days_until_departure}</span>
                </span>
                <span>
                  {weather.within_16_days
                    ? `${weather.daily[0]?.temp_max ?? 28}°C ${
                        weather.daily[0]?.condition ?? "Cerah"
                      }`
                    : "Di luar 16 hari"}
                </span>
              </div>
            )}

            {/* Pax & Contact */}
            <div className="grid grid-cols-3 gap-2">
              <div className="surface-3d-inset rounded-xl px-2.5 py-2 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-teal-700" />
                <input
                  type="number"
                  min={1}
                  max={selectedSchedule?.available_quota || 10}
                  value={paxCount}
                  onChange={(e) =>
                    setPaxCount(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full bg-transparent text-xs font-extrabold outline-none"
                />
              </div>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Nama"
                className="col-span-2 surface-3d-inset rounded-xl px-3 py-2 text-xs font-semibold outline-none"
              />
            </div>

            {/* Total Row */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-bold text-ink-500">
                Total ({paxCount} Org + Layanan)
              </span>
              <span className="text-lg font-extrabold text-teal-700">
                {formatIDR(totalPrice)}
              </span>
            </div>

            {errorMsg && (
              <div className="text-xs font-bold text-rose-700">{errorMsg}</div>
            )}

            <button
              type="button"
              disabled={
                holding ||
                !selectedSchedule ||
                selectedSchedule.available_quota < paxCount
              }
              onClick={handleDirectHold}
              className="w-full btn-3d-teal py-3.5 rounded-2xl text-sm font-bold disabled:opacity-50"
            >
              {holding ? "Menahan Slot..." : "Tahan Slot & Bayar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
