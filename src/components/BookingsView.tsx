"use client";

import React from "react";
import { Calendar, Check, Clock, CreditCard, MapPin, Ticket, Users } from "lucide-react";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import { createScenicFallbackSvg, formatDateID, formatIDR } from "@/lib/format";
import { BookingRecord } from "@/lib/types";

export function BookingsView({
  bookings,
  onOpenPaymentModal,
  onGoToAiSearch,
}: {
  bookings: BookingRecord[];
  onOpenPaymentModal: (booking: BookingRecord) => void;
  onGoToAiSearch: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="surface-3d rounded-[30px] p-5 flex items-center justify-between gap-4">
        <h2 className="font-serif text-2xl font-bold text-ink-900">
          Pesanan Saya ({bookings.length})
        </h2>
        <button
          type="button"
          onClick={onGoToAiSearch}
          className="btn-3d-teal px-5 py-2.5 rounded-2xl text-xs font-bold"
        >
          + Cari Trip Baru
        </button>
      </div>

      {bookings.length === 0 ? (
        <div className="surface-3d rounded-[30px] p-12 text-center">
          <Ticket className="w-10 h-10 text-teal-600 mx-auto mb-2" />
          <div className="font-serif text-lg font-bold">Belum Ada Pesanan</div>
        </div>
      ) : (
        <div className="grid gap-4">
          {bookings.map((b, idx) => (
            <Tilt3DCard
              key={b.id}
              maxTilt={3}
              className="surface-3d rounded-[28px] p-4 flex flex-col sm:flex-row gap-4 items-center"
            >
              <img
                src={b.trip_hero_image || ""}
                alt={b.trip_title || "Trip"}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src =
                    createScenicFallbackSvg(b.trip_destination || "Trip", idx);
                }}
                className="w-full sm:w-36 h-28 rounded-2xl object-cover photo-3d flex-shrink-0"
              />

              <div className="flex-1 min-w-0 space-y-1.5 w-full">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-bold bg-ink-900 text-white px-2.5 py-0.5 rounded-lg">
                    {b.booking_code}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                      b.booking_status === "CONFIRMED"
                        ? "bg-teal-100 text-teal-800"
                        : b.booking_status === "SLOT_HELD"
                          ? "bg-amber-100 text-amber-900"
                          : b.booking_status === "WAITING_PARTNER_CONFIRMATION"
                            ? "bg-sky-100 text-sky-900"
                            : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {b.booking_status === "CONFIRMED" ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Terkonfirmasi</span>
                      </>
                    ) : b.booking_status === "SLOT_HELD" ? (
                      <>
                        <Clock className="w-3 h-3" />
                        <span>Slot Ditahan</span>
                      </>
                    ) : b.booking_status === "WAITING_PARTNER_CONFIRMATION" ? (
                      <span>Menunggu Mitra</span>
                    ) : (
                      <span>{b.booking_status}</span>
                    )}
                  </span>
                </div>

                <h3 className="font-serif text-lg font-bold text-ink-900 truncate">
                  {b.trip_title}
                </h3>

                <div className="flex flex-wrap gap-3 text-xs font-semibold text-ink-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-teal-600" />
                    {formatDateID(b.start_date)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-teal-600" />
                    {b.pax_count} Org
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-600" />
                    {b.trip_destination}
                  </span>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2">
                <div className="text-base font-extrabold text-teal-700">
                  {formatIDR(b.total_price)}
                </div>
                {b.booking_status === "SLOT_HELD" && (
                  <button
                    type="button"
                    onClick={() => onOpenPaymentModal(b)}
                    className="btn-3d-teal px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Bayar</span>
                  </button>
                )}
              </div>
            </Tilt3DCard>
          ))}
        </div>
      )}
    </div>
  );
}
