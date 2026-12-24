"use client";

import React, { useState } from "react";
import {
  Building2,
  CalendarPlus,
  Check,
  Lock,
  Plus,
  Users,
  X,
} from "lucide-react";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import {
  createScenicFallbackSvg,
  formatDateID,
  formatIDR,
  formatShortIDR,
} from "@/lib/format";
import { BookingRecord, Partner, Trip, User } from "@/lib/types";

export function PartnerDashboard({
  activeUser,
  users,
  partners,
  trips,
  bookings,
  onSwitchUser,
  onRefreshState,
}: {
  activeUser: User;
  users: User[];
  partners: Partner[];
  trips: Trip[];
  bookings: BookingRecord[];
  onSwitchUser: (userId: string) => void;
  onRefreshState: () => Promise<void>;
}) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [newScheduleDate, setNewScheduleDate] = useState<Record<string, string>>(
    {}
  );
  const [newScheduleQuota, setNewScheduleQuota] = useState<
    Record<string, number>
  >({});

  const defaultFuture = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  const [newTrip, setNewTrip] = useState({
    title: "",
    destination: "Labuan Bajo",
    duration_days: 3,
    duration_nights: 2,
    price_per_pax: 2450000,
    activitiesText: "snorkeling, island hopping",
    initial_start_date: defaultFuture,
    initial_quota: 12,
  });

  const partnerUsers = users.filter((u) => u.role === "PARTNER");

  if (activeUser.role === "TRAVELER") {
    return (
      <div className="surface-3d rounded-[32px] p-8 text-center max-w-lg mx-auto space-y-4">
        <div className="w-14 h-14 rounded-2xl orb-3d-teal text-white flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="font-serif text-2xl font-bold text-ink-900">
          Akses Khusus Mitra UMKM
        </h2>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          {partnerUsers.map((pu) => (
            <button
              key={pu.id}
              type="button"
              onClick={() => onSwitchUser(pu.id)}
              className="btn-3d-teal px-5 py-3 rounded-2xl text-xs font-bold inline-flex items-center gap-2"
            >
              <Building2 className="w-4 h-4" />
              <span>{pu.name.split("(")[0].trim()}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const ownedPartner = partners.find((p) => p.id === activeUser.partner_id);
  const scopedTrips =
    activeUser.role === "ADMIN"
      ? trips
      : trips.filter((t) => t.partner_id === activeUser.partner_id);
  const scopedBookings =
    activeUser.role === "ADMIN"
      ? bookings
      : bookings.filter((b) => b.partner_id === activeUser.partner_id);

  const waitingCount = scopedBookings.filter(
    (b) => b.booking_status === "WAITING_PARTNER_CONFIRMATION"
  ).length;
  const confirmedRevenue = scopedBookings
    .filter(
      (b) =>
        b.booking_status === "CONFIRMED" ||
        b.booking_status === "WAITING_PARTNER_CONFIRMATION"
    )
    .reduce((acc, b) => acc + b.total_price, 0);
  const totalOpenSlots = scopedTrips.reduce(
    (acc, t) =>
      acc +
      (t.schedules || []).reduce((sAcc, s) => sAcc + s.available_quota, 0),
    0
  );

  const handleBookingDecision = async (
    bookingId: string,
    action: "CONFIRM" | "REJECT"
  ) => {
    setActionBusy(bookingId);
    try {
      await fetch("/api/partner/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorUserId: activeUser.id,
          bookingId,
          action,
        }),
      });
      await onRefreshState();
    } finally {
      setActionBusy(null);
    }
  };

  const handleToggleTripActive = async (trip: Trip) => {
    await fetch("/api/partner/trips", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorUserId: activeUser.id,
        tripId: trip.id,
        active: !trip.active,
      }),
    });
    await onRefreshState();
  };

  const handleAddSchedule = async (tripId: string) => {
    const startDate = newScheduleDate[tripId] || defaultFuture;
    const quotaTotal = Number(newScheduleQuota[tripId] || 12);
    await fetch("/api/partner/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorUserId: activeUser.id,
        tripId,
        startDate,
        quotaTotal,
      }),
    });
    await onRefreshState();
  };

  const handleAdjustQuota = async (scheduleId: string, nextQuota: number) => {
    await fetch("/api/partner/schedules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorUserId: activeUser.id,
        scheduleId,
        quotaTotal: nextQuota,
      }),
    });
    await onRefreshState();
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBusy("create");
    try {
      const res = await fetch("/api/partner/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorUserId: activeUser.id,
          title: newTrip.title,
          destination: newTrip.destination,
          island_region: newTrip.destination,
          province: "Indonesia",
          duration_days: Number(newTrip.duration_days),
          duration_nights: Number(newTrip.duration_nights),
          price_per_pax: Number(newTrip.price_per_pax),
          category: "Open Trip",
          activities: newTrip.activitiesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          meeting_point: `Dermaga Utama ${newTrip.destination}`,
          latitude: -8.5,
          longitude: 119.8,
          description: `Open trip ${newTrip.title} bersama mitra resmi.`,
          initial_start_date: newTrip.initial_start_date,
          initial_quota: Number(newTrip.initial_quota),
        }),
      });
      if (res.ok) {
        setShowCreateForm(false);
        setNewTrip((p) => ({ ...p, title: "" }));
        await onRefreshState();
      }
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact 3D Partner Header */}
      <div className="teal-3d-card rounded-[32px] p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-teal-200">
            Dashboard Mitra
          </span>
          <h2 className="font-serif text-2xl font-bold mt-0.5">
            {ownedPartner ? ownedPartner.name : "Admin ONE TRIV"}
          </h2>
        </div>

        {activeUser.role === "PARTNER" && (
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="btn-3d-cream px-5 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreateForm ? "Tutup" : "Paket Baru"}</span>
          </button>
        )}
      </div>

      {/* 4 Crisp 3D Metric Blocks */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Paket", value: `${scopedTrips.length}` },
          { label: "Slot Kosong", value: `${totalOpenSlots}` },
          { label: "Perlu Konfirmasi", value: `${waitingCount}` },
          { label: "Transaksi", value: formatShortIDR(confirmedRevenue) },
        ].map((m) => (
          <Tilt3DCard
            key={m.label}
            maxTilt={4}
            className="surface-3d rounded-[26px] p-4"
          >
            <div className="text-xs font-bold text-ink-400">{m.label}</div>
            <div className="text-2xl font-extrabold text-ink-900 mt-1">
              {m.value}
            </div>
          </Tilt3DCard>
        ))}
      </div>

      {/* Minimal Create Package Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTrip}
          className="surface-3d rounded-[28px] p-5 grid sm:grid-cols-3 gap-3 text-xs"
        >
          <input
            required
            type="text"
            value={newTrip.title}
            onChange={(e) => setNewTrip({ ...newTrip, title: e.target.value })}
            placeholder="Nama Paket Open Trip"
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl surface-3d-inset font-semibold outline-none"
          />
          <input
            required
            type="text"
            value={newTrip.destination}
            onChange={(e) =>
              setNewTrip({ ...newTrip, destination: e.target.value })
            }
            placeholder="Destinasi"
            className="px-3.5 py-2.5 rounded-xl surface-3d-inset font-semibold outline-none"
          />
          <input
            required
            type="number"
            value={newTrip.price_per_pax}
            onChange={(e) =>
              setNewTrip({ ...newTrip, price_per_pax: Number(e.target.value) })
            }
            placeholder="Harga / Org"
            className="px-3.5 py-2.5 rounded-xl surface-3d-inset font-semibold outline-none"
          />
          <input
            required
            type="date"
            value={newTrip.initial_start_date}
            onChange={(e) =>
              setNewTrip({ ...newTrip, initial_start_date: e.target.value })
            }
            className="px-3.5 py-2.5 rounded-xl surface-3d-inset font-semibold outline-none"
          />
          <button
            type="submit"
            disabled={actionBusy === "create"}
            className="btn-3d-teal py-2.5 rounded-xl font-bold"
          >
            Simpan Paket
          </button>
        </form>
      )}

      {/* Pesanan Masuk */}
      <div className="surface-3d rounded-[30px] p-5 space-y-3">
        <h3 className="font-serif text-lg font-bold text-ink-900">
          Pesanan Masuk
        </h3>

        {scopedBookings.length === 0 ? (
          <div className="text-xs text-ink-400 py-4 text-center">
            Belum ada pesanan.
          </div>
        ) : (
          <div className="space-y-2.5">
            {scopedBookings.map((b) => (
              <div
                key={b.id}
                className="surface-3d-sub rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="font-mono font-bold bg-ink-900 text-white px-2 py-0.5 rounded-md">
                    {b.booking_code}
                  </span>
                  <span className="font-extrabold text-ink-900">
                    {b.trip_title}
                  </span>
                  <span className="text-ink-500 inline-flex items-center gap-1 font-semibold">
                    <Users className="w-3.5 h-3.5 text-teal-600" />
                    {b.contact_name} ({b.pax_count} org)
                  </span>
                  <span className="font-bold text-teal-700">
                    {formatIDR(b.total_price)}
                  </span>
                </div>

                {b.booking_status === "WAITING_PARTNER_CONFIRMATION" ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusy === b.id}
                      onClick={() => handleBookingDecision(b.id, "CONFIRM")}
                      className="btn-3d-teal px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Konfirmasi</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy === b.id}
                      onClick={() => handleBookingDecision(b.id, "REJECT")}
                      className="btn-3d-cream px-3 py-1.5 rounded-xl text-xs font-bold text-rose-700 inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak</span>
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-ivory-200 text-ink-700">
                    {b.booking_status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Paket & Kuota Jadwal */}
      <div className="surface-3d rounded-[30px] p-5 space-y-3.5">
        <h3 className="font-serif text-lg font-bold text-ink-900">
          Paket & Kuota Jadwal
        </h3>

        {scopedTrips.map((trip, idx) => (
          <div
            key={trip.id}
            className="surface-3d-sub rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={trip.hero_image}
                  alt={trip.title}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      createScenicFallbackSvg(trip.destination, idx);
                  }}
                  className="w-12 h-12 rounded-xl object-cover photo-3d"
                />
                <div>
                  <div className="text-sm font-extrabold text-ink-900">
                    {trip.title}
                  </div>
                  <div className="text-xs text-teal-700 font-bold">
                    {formatShortIDR(trip.price_per_pax)}/org •{" "}
                    {trip.duration_days}H{trip.duration_nights}M
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleTripActive(trip)}
                className="btn-3d-cream px-3 py-1.5 rounded-xl text-[11px] font-bold"
              >
                {trip.active ? "Aktif" : "Nonaktif"}
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-2">
              {(trip.schedules || []).map((sch) => (
                <div
                  key={sch.id}
                  className="surface-3d-inset rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-ink-900">
                      {formatDateID(sch.start_date)}
                    </div>
                    <div className="text-[10px] font-bold text-teal-700">
                      Sisa {sch.available_quota}/{sch.quota_total}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleAdjustQuota(
                          sch.id,
                          Math.max(1, sch.quota_total - 1)
                        )
                      }
                      className="w-6 h-6 rounded-lg bg-white shadow font-extrabold"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleAdjustQuota(sch.id, sch.quota_total + 1)
                      }
                      className="w-6 h-6 rounded-lg bg-white shadow font-extrabold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}

              <div className="surface-3d-inset rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                <input
                  type="date"
                  value={newScheduleDate[trip.id] || defaultFuture}
                  onChange={(e) =>
                    setNewScheduleDate({
                      ...newScheduleDate,
                      [trip.id]: e.target.value,
                    })
                  }
                  className="flex-1 min-w-0 bg-transparent text-[11px] font-bold outline-none"
                />
                <input
                  type="number"
                  min={2}
                  value={newScheduleQuota[trip.id] ?? 12}
                  onChange={(e) =>
                    setNewScheduleQuota({
                      ...newScheduleQuota,
                      [trip.id]: Number(e.target.value),
                    })
                  }
                  className="w-10 bg-white rounded-md px-1 py-1 text-[11px] font-bold text-center"
                />
                <button
                  type="button"
                  onClick={() => handleAddSchedule(trip.id)}
                  className="p-1.5 rounded-lg btn-3d-teal"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
