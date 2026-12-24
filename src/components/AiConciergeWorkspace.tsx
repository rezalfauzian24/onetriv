"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudSun,
  Compass,
  Edit3,
  MapPin,
  Send,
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
import { AgentLogRecord, BookingRecord, User } from "@/lib/types";

const QUICK_GOALS = [
  {
    title: "Labuan Bajo • 2 Org • 6 Jt",
    prompt:
      "Carikan open trip Labuan Bajo 3 hari 2 malam untuk 2 orang akhir bulan ini, anggaran maksimal Rp6 juta, prioritas snorkeling",
  },
  {
    title: "Bali • Tanpa Jml Peserta",
    prompt:
      "Carikan open trip Bali Nusa Penida 3 hari 2 malam minggu depan prioritas snorkeling",
  },
  {
    title: "Raja Ampat • Budget 5 Jt",
    prompt:
      "Carikan open trip Raja Ampat 4 hari 3 malam untuk 2 orang, anggaran maksimal Rp5 juta",
  },
  {
    title: "Labuan Bajo • >16 Hari",
    prompt:
      "Carikan open trip Labuan Bajo 3 hari 2 malam untuk 2 orang bulan depan, anggaran maksimal Rp6 juta",
  },
];

const TOOL_LABELS: Record<string, string> = {
  search_trips: "Cari Paket",
  check_availability: "Cek Kuota",
  get_weather_forecast: "Cek Cuaca",
  calculate_price: "Hitung Biaya",
};

export function AiConciergeWorkspace({
  activeUser,
  agentLogs,
  activeLog,
  initialPrompt = "",
  onRunGoal,
  onSelectLog,
  onHoldApprovedBooking,
  onRefreshState,
}: {
  activeUser: User;
  agentLogs: AgentLogRecord[];
  activeLog: AgentLogRecord | null;
  customApiKey?: string;
  hasServerGeminiKey?: boolean;
  initialPrompt?: string;
  onRunGoal: (goal: string) => Promise<void>;
  onSelectLog: (log: AgentLogRecord) => void;
  onHoldApprovedBooking: (booking: BookingRecord) => void;
  onRefreshState: () => Promise<void>;
}) {
  const [goalInput, setGoalInput] = useState(
    initialPrompt ||
      "Carikan open trip Labuan Bajo 3 hari 2 malam untuk 2 orang akhir bulan ini, anggaran maksimal Rp6 juta, prioritas snorkeling"
  );
  const [running, setRunning] = useState(false);
  const [decisionLoading, setDecisionLoading] = useState<string | null>(null);
  const [expandedToolId, setExpandedToolId] = useState<string | null>(null);
  const [contactName, setContactName] = useState(activeUser.name);
  const [contactPhone, setContactPhone] = useState("0812-8877-2026");
  const [notice, setNotice] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialPrompt) setGoalInput(initialPrompt);
  }, [initialPrompt]);

  const handleSubmit = async (e?: React.FormEvent, overridePrompt?: string) => {
    e?.preventDefault();
    const targetGoal = (overridePrompt ?? goalInput).trim();
    if (!targetGoal || running) return;
    if (overridePrompt) setGoalInput(overridePrompt);
    setNotice(null);
    setRunning(true);
    try {
      await onRunGoal(targetGoal);
    } finally {
      setRunning(false);
    }
  };

  const handleDecision = async (
    decision: "APPROVE_AND_HOLD" | "ADJUST" | "REJECT"
  ) => {
    if (!activeLog || !activeLog.offer_token) return;
    setDecisionLoading(decision);
    setNotice(null);

    try {
      const res = await fetch("/api/agent/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentLogId: activeLog.id,
          offerToken: activeLog.offer_token,
          userId: activeUser.id,
          decision,
          contactName,
          contactPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || "Gagal memproses.");
        return;
      }

      await onRefreshState();

      if (decision === "APPROVE_AND_HOLD" && data.booking) {
        onHoldApprovedBooking(data.booking);
      } else if (decision === "ADJUST") {
        const rec = activeLog.recommendation;
        if (rec) {
          setGoalInput(
            `Carikan open trip ${rec.trip.destination} ${rec.trip.duration_days} hari ${rec.trip.duration_nights} malam untuk ${
              rec.pax_count + 1
            } orang akhir bulan ini, anggaran maksimal ${formatIDR(
              rec.pricing.total_price + 3000000
            )}`
          );
        }
        setNotice("Silakan ubah kebutuhan di kolom atas lalu klik Cari.");
      } else if (decision === "REJECT") {
        setNotice("Penawaran ditolak • Tidak ada slot yang ditahan.");
      }
    } finally {
      setDecisionLoading(null);
    }
  };

  const statusChip = (status: AgentLogRecord["status"]) => {
    const map: Record<AgentLogRecord["status"], { label: string; cls: string }> = {
      AWAITING_APPROVAL: {
        label: "Menunggu Persetujuan",
        cls: "bg-amber-100 text-amber-900",
      },
      APPROVED_SLOT_HELD: {
        label: "Slot Ditahan",
        cls: "bg-teal-100 text-teal-800",
      },
      NEEDS_CLARIFICATION: {
        label: "Data Kurang",
        cls: "bg-sky-100 text-sky-900",
      },
      NO_EXACT_MATCH: {
        label: "Saran Pelonggaran",
        cls: "bg-orange-100 text-orange-900",
      },
      ADJUSTED: {
        label: "Disesuaikan",
        cls: "bg-ivory-200 text-ink-700",
      },
      REJECTED: {
        label: "Ditolak",
        cls: "bg-rose-100 text-rose-800",
      },
    };
    const s = map[status];
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-bold ${s.cls}`}>
        {s.label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. CLEAN 3D SEARCH BAR + SHORT CHIPS */}
      <div className="surface-3d rounded-[32px] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif text-2xl font-bold text-ink-900">
            Pencarian Open Trip
          </h2>
          <span className="text-xs font-bold text-teal-700 bg-teal-50 px-3 py-1 rounded-full">
            Read-Only Check
          </span>
        </div>

        <form onSubmit={(e) => handleSubmit(e)} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              placeholder="Tulis destinasi, durasi, jumlah orang & budget..."
              className="flex-1 rounded-2xl surface-3d-inset px-4 py-3.5 text-sm font-medium text-ink-900 outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={running || !goalInput.trim()}
              className="btn-3d-teal px-6 py-3.5 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 flex-shrink-0 disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{running ? "Mengecek..." : "Cari Trip"}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {QUICK_GOALS.map((q) => (
              <button
                key={q.title}
                type="button"
                disabled={running}
                onClick={() => handleSubmit(undefined, q.prompt)}
                className="btn-3d-cream px-3.5 py-1.5 rounded-full text-xs font-bold"
              >
                {q.title}
              </button>
            ))}
          </div>
        </form>
      </div>

      {notice && (
        <div className="surface-3d-sub rounded-2xl px-4 py-3 text-xs font-bold text-teal-800">
          {notice}
        </div>
      )}

      {/* 2. SPLIT 3D VIEW: COMPACT ACTION LOG (LEFT) + 3D TICKET APPROVAL GATE (RIGHT) */}
      {activeLog && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: COMPACT POINT-BY-POINT ACTION LOG */}
          <div className="lg:col-span-5 surface-3d rounded-[30px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-ink-900">
                Action Log
              </h3>
              {statusChip(activeLog.status)}
            </div>

            {/* Rencana Poin Singkat */}
            <div className="space-y-2">
              {activeLog.task_plan.map((st, idx) => (
                <div
                  key={st.id}
                  className="surface-3d-sub rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5"
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center flex-shrink-0 ${
                      st.status === "DONE"
                        ? "bg-teal-600 text-white shadow"
                        : "bg-amber-200 text-amber-900"
                    }`}
                  >
                    {st.status === "DONE" ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </span>
                  <span className="text-xs font-bold text-ink-900 truncate">
                    {st.label.replace(/\s*\(.*\)/, "")}
                  </span>
                </div>
              ))}
            </div>

            {/* Tool Calls Poin Singkat */}
            {activeLog.tool_calls.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-ivory-200">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-400">
                  Fungsi Sistem ({activeLog.tool_calls.length})
                </div>

                {activeLog.tool_calls.map((tc) => {
                  const open = expandedToolId === tc.id;
                  return (
                    <div
                      key={tc.id}
                      className="surface-3d-sub rounded-2xl overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedToolId(open ? null : tc.id)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded-lg bg-ink-900 text-white font-mono text-[10px] font-bold">
                            {tc.tool_name}
                          </span>
                          <span className="text-xs font-semibold text-ink-700 truncate">
                            {TOOL_LABELS[tc.tool_name] || tc.tool_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className="text-[10px] font-bold text-teal-700">
                            {tc.duration_ms}ms
                          </span>
                          {open ? (
                            <ChevronUp className="w-3.5 h-3.5 text-ink-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-ink-400" />
                          )}
                        </div>
                      </button>

                      {open && (
                        <div className="px-3.5 pb-3 pt-1 bg-ink-900 text-ivory-100 text-[10px] font-mono overflow-x-auto">
                          <pre className="whitespace-pre-wrap max-h-36 overflow-y-auto">
                            {JSON.stringify(
                              { args: tc.arguments, out: tc.result_summary },
                              null,
                              2
                            )}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Riwayat Singkat */}
            {agentLogs.length > 1 && (
              <div className="pt-2 border-t border-ivory-200 flex gap-1.5 overflow-x-auto pb-1">
                {agentLogs.slice(0, 5).map((lg, i) => (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => onSelectLog(lg)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold flex-shrink-0 ${
                      lg.id === activeLog.id
                        ? "bg-teal-600 text-white"
                        : "bg-ivory-200/80 text-ink-700"
                    }`}
                  >
                    #{i + 1} {lg.parsed_constraints.destination || "Trip"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: CONCISE RESULT / 3D APPROVAL GATE CARD */}
          <div className="lg:col-span-7 space-y-4">
            {/* Case A: Missing Pax / Clarification (Short Point Only!) */}
            {activeLog.status === "NEEDS_CLARIFICATION" && (
              <div className="surface-3d rounded-[30px] p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl orb-3d-teal text-white flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif text-xl font-bold text-ink-900">
                      Berapa jumlah peserta?
                    </h3>
                    <p className="text-xs text-ink-500">
                      Pilih jumlah orang untuk cek sisa kuota & total harga:
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {(activeLog.clarification_questions || []).map((q, idx) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSubmit(undefined, q)}
                      className="btn-3d-teal px-4 py-2.5 rounded-2xl text-xs font-bold"
                    >
                      {idx === 0 ? "1 Orang" : idx === 1 ? "2 Orang (Maks 6 Jt)" : "4 Orang (Maks 10 Jt)"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Case B: Constraint Relaxation (Short Bullet Points Only!) */}
            {activeLog.status === "NO_EXACT_MATCH" && (
              <div className="surface-3d rounded-[30px] p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-400 text-ink-900 shadow-md flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif text-xl font-bold text-ink-900">
                      Belum Ada Paket Sesuai Budget
                    </h3>
                    <p className="text-xs text-ink-500">
                      Pilih opsi pelonggaran yang tersedia di katalog:
                    </p>
                  </div>
                </div>

                <div className="grid gap-2.5">
                  {(activeLog.relaxation_suggestions || []).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleSubmit(undefined, s)}
                      className="btn-3d-cream p-3.5 rounded-2xl text-left text-xs font-bold flex items-center justify-between gap-3"
                    >
                      <span className="truncate">{s.replace("Carikan open trip ", "")}</span>
                      <span className="px-3 py-1 rounded-full bg-teal-600 text-white text-[11px] flex-shrink-0">
                        Pilih
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Case C: 3D APPROVAL GATE TICKET */}
            {activeLog.recommendation && (
              <Tilt3DCard maxTilt={3} className="surface-3d rounded-[32px] overflow-hidden">
                {/* Top 3D Teal Header */}
                <div className="teal-3d-card px-6 py-4 text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4 h-4 text-amber-300" />
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Approval Gate
                    </span>
                  </div>
                  <span className="font-mono text-xs bg-black/20 px-2.5 py-1 rounded-lg">
                    {activeLog.recommendation.offer_token}
                  </span>
                </div>

                <div className="p-6 space-y-5">
                  {/* Photo + Essential Title */}
                  <div className="flex flex-col sm:flex-row gap-4 items-center">
                    <img
                      src={activeLog.recommendation.trip.hero_image}
                      alt={activeLog.recommendation.trip.title}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src =
                          createScenicFallbackSvg(
                            activeLog.recommendation!.trip.destination,
                            1
                          );
                      }}
                      className="w-full sm:w-40 h-32 rounded-2xl object-cover photo-3d flex-shrink-0"
                    />
                    <div className="flex-1 space-y-2 w-full">
                      <div className="text-xs font-bold text-teal-700">
                        {activeLog.recommendation.trip.partner_name} • ★{" "}
                        {activeLog.recommendation.trip.rating}
                      </div>
                      <h3 className="font-serif text-2xl font-bold text-ink-900 leading-tight">
                        {activeLog.recommendation.trip.title}
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {activeLog.recommendation.trip.activities
                          .slice(0, 4)
                          .map((act) => (
                            <span
                              key={act}
                              className="px-2.5 py-0.5 rounded-full bg-ivory-200/80 text-ink-800 text-[11px] font-bold capitalize"
                            >
                              {act}
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>

                  {/* 4 Key Point Pills (Zero Long Text!) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="surface-3d-sub rounded-2xl p-3">
                      <div className="text-[10px] font-bold uppercase text-ink-400 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-teal-600" />
                        <span>Destinasi</span>
                      </div>
                      <div className="text-xs font-extrabold text-ink-900 mt-1">
                        {activeLog.recommendation.trip.destination}
                      </div>
                      <div className="text-[11px] text-ink-500">
                        {activeLog.recommendation.trip.duration_days}H
                        {activeLog.recommendation.trip.duration_nights}M
                      </div>
                    </div>

                    <div className="surface-3d-sub rounded-2xl p-3">
                      <div className="text-[10px] font-bold uppercase text-ink-400 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-teal-600" />
                        <span>Jadwal & Slot</span>
                      </div>
                      <div className="text-xs font-extrabold text-ink-900 mt-1">
                        {formatDateID(
                          activeLog.recommendation.schedule.start_date
                        )}
                      </div>
                      <div className="text-[11px] text-teal-700 font-bold">
                        Sisa {activeLog.recommendation.schedule.available_quota}{" "}
                        slot
                      </div>
                    </div>

                    <div className="surface-3d-sub rounded-2xl p-3">
                      <div className="text-[10px] font-bold uppercase text-ink-400 flex items-center gap-1">
                        <CloudSun className="w-3 h-3 text-teal-600" />
                        <span>Cuaca</span>
                      </div>
                      <div className="text-xs font-extrabold text-ink-900 mt-1">
                        {activeLog.recommendation.weather.within_16_days
                          ? `${
                              activeLog.recommendation.weather.daily[0]
                                ?.temp_max ?? 28
                            }°C ${
                              activeLog.recommendation.weather.daily[0]
                                ?.condition ?? "Cerah"
                            }`
                          : "> 16 Hari"}
                      </div>
                      <div className="text-[11px] text-ink-500">
                        {activeLog.recommendation.weather.within_16_days
                          ? "Open-Meteo"
                          : "Belum tersedia"}
                      </div>
                    </div>

                    <div className="surface-3d-sub rounded-2xl p-3">
                      <div className="text-[10px] font-bold uppercase text-ink-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-teal-600" />
                        <span>
                          Total ({activeLog.recommendation.pax_count} Org)
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-teal-700 mt-1">
                        {formatShortIDR(
                          activeLog.recommendation.pricing.total_price
                        )}
                      </div>
                      <div className="text-[10px] text-ink-500">
                        {formatIDR(
                          activeLog.recommendation.pricing.total_price
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Minimal 2-Input Contact Row */}
                  {activeLog.status === "AWAITING_APPROVAL" && (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Nama Pemesan"
                        className="px-3.5 py-2.5 rounded-xl surface-3d-inset text-xs font-semibold outline-none"
                      />
                      <input
                        type="text"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="No. WhatsApp"
                        className="px-3.5 py-2.5 rounded-xl surface-3d-inset text-xs font-semibold outline-none"
                      />
                    </div>
                  )}

                  {/* 3 Tactile 3D Decision Buttons */}
                  {activeLog.status === "AWAITING_APPROVAL" ? (
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button
                        type="button"
                        disabled={Boolean(decisionLoading)}
                        onClick={() => handleDecision("APPROVE_AND_HOLD")}
                        className="flex-1 min-w-[190px] btn-3d-teal py-3.5 px-5 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {decisionLoading === "APPROVE_AND_HOLD"
                            ? "Menahan Slot..."
                            : "Setujui & Tahan Slot"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(decisionLoading)}
                        onClick={() => handleDecision("ADJUST")}
                        className="btn-3d-cream py-3.5 px-5 rounded-2xl text-sm font-bold inline-flex items-center gap-1.5"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>Sesuaikan</span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(decisionLoading)}
                        onClick={() => handleDecision("REJECT")}
                        className="btn-3d-cream py-3.5 px-4 rounded-2xl text-sm font-bold text-rose-700 inline-flex items-center gap-1.5"
                      >
                        <X className="w-4 h-4" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  ) : (
                    <div className="surface-3d-inset rounded-2xl px-4 py-3 flex items-center justify-between text-xs font-bold">
                      <span>Status Penawaran</span>
                      {statusChip(activeLog.status)}
                    </div>
                  )}
                </div>
              </Tilt3DCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
