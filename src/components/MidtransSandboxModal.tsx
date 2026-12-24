"use client";

import React, { useEffect, useState } from "react";
import { Check, Clock, CreditCard, QrCode, Smartphone, X } from "lucide-react";
import { formatIDR } from "@/lib/format";
import { BookingRecord } from "@/lib/types";

const PAYMENT_CHANNELS = [
  {
    id: "QRIS Midtrans Sandbox" as const,
    label: "QRIS",
    icon: QrCode,
    code: "ID2026ONETRIV8899",
  },
  {
    id: "BCA Virtual Account (Sandbox)" as const,
    label: "BCA VA",
    icon: CreditCard,
    code: "8277 0812 8877",
  },
  {
    id: "Mandiri Bill Sandbox" as const,
    label: "Mandiri",
    icon: CreditCard,
    code: "70012 9920 2611",
  },
  {
    id: "GoPay Sandbox" as const,
    label: "GoPay",
    icon: Smartphone,
    code: "ONE TRIV SANDBOX",
  },
];

export function MidtransSandboxModal({
  booking,
  onClose,
  onCompleted,
}: {
  booking: BookingRecord | null;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}) {
  const [selectedChannel, setSelectedChannel] = useState<
    (typeof PAYMENT_CHANNELS)[number]["id"]
  >("QRIS Midtrans Sandbox");
  const [submitting, setSubmitting] = useState(false);
  const [remainingSec, setRemainingSec] = useState(900);

  useEffect(() => {
    if (!booking?.hold_expires_at) return;
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor(
          (new Date(booking.hold_expires_at!).getTime() - Date.now()) / 1000
        )
      );
      setRemainingSec(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [booking]);

  if (!booking) return null;

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const secs = String(remainingSec % 60).padStart(2, "0");

  const handleAction = async (action: "PAY_SUCCESS" | "CANCEL_HOLD") => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/midtrans-sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          action,
          paymentMethod: selectedChannel,
        }),
      });
      if (res.ok) {
        await onCompleted();
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const currentChannel =
    PAYMENT_CHANNELS.find((c) => c.id === selectedChannel) || PAYMENT_CHANNELS[0];

  return (
    <div className="fixed inset-0 z-50 bg-ink-900/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="surface-3d rounded-[34px] max-w-md w-full overflow-hidden">
        <div className="teal-3d-card p-5 text-white flex items-center justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
              Midtrans Sandbox
            </div>
            <h3 className="font-serif text-xl font-bold mt-0.5">
              {booking.booking_code}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between surface-3d-sub rounded-2xl px-4 py-3">
            <div>
              <div className="text-xs font-bold text-ink-500">
                {booking.pax_count} Peserta • Slot Ditahan
              </div>
              <div className="text-xl font-extrabold text-teal-700">
                {formatIDR(booking.total_price)}
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 font-mono text-xs font-extrabold">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {mins}:{secs}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {PAYMENT_CHANNELS.map((ch) => {
              const Icon = ch.icon;
              const active = ch.id === selectedChannel;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChannel(ch.id)}
                  className={`p-3 rounded-2xl flex items-center gap-2.5 text-xs font-bold transition ${
                    active
                      ? "btn-3d-teal"
                      : "btn-3d-cream"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>

          <div className="surface-3d-inset rounded-2xl p-3 text-center font-mono text-xs font-bold text-ink-800">
            {currentChannel.code}
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleAction("PAY_SUCCESS")}
              className="flex-1 btn-3d-teal py-3.5 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? "Proses..." : "Bayar Sekarang"}</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleAction("CANCEL_HOLD")}
              className="btn-3d-cream px-4 py-3.5 rounded-2xl text-xs font-bold text-rose-700"
            >
              Batal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
