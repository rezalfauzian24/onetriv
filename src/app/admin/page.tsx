"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Check,
  Compass,
  LogOut,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  Terminal,
  Ticket,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import { formatDateID, formatIDR, formatShortIDR } from "@/lib/format";
import {
  AgentLogRecord,
  BookingRecord,
  Partner,
  Trip,
  User,
} from "@/lib/types";

const ADMIN_STORAGE_KEY = "onetriv_admin_session";
const PORTAL_STORAGE_KEY = "onetriv_portal_user_id";

type AdminTab = "approvals" | "packages" | "bookings" | "logs" | "users";

export default function AdminApprovalPage() {
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("approvals");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [partners, setPartners] = useState<Partner[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentLogRecord[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [actionId, setActionId] = useState<string | null>(null);

  const loadOverview = useCallback(async (adminId: string) => {
    const res = await fetch(
      `/api/admin/overview?adminUserId=${encodeURIComponent(adminId)}`
    );
    if (res.ok) {
      const data = await res.json();
      setPartners(data.partners || []);
      setTrips(data.trips || []);
      setBookings(data.bookings || []);
      setAgentLogs(data.agentLogs || []);
      setUsers(data.users || []);
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as User;
        if (parsed?.role === "ADMIN") {
          setAdminUser(parsed);
          localStorage.setItem(PORTAL_STORAGE_KEY, parsed.id);
          loadOverview(parsed.id);
        }
      } catch {}
    }
  }, [loadOverview]);

  const handleLogin = async (
    e?: React.FormEvent,
    overrideEmail?: string,
    overridePass?: string
  ) => {
    e?.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: overrideEmail ?? email,
          password: overridePass ?? password,
          expectedRole: "ADMIN",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal masuk Admin.");
        return;
      }
      setAdminUser(data.user);
      localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(data.user));
      localStorage.setItem(PORTAL_STORAGE_KEY, data.user.id);
      await loadOverview(data.user.id);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(ADMIN_STORAGE_KEY);
    if (localStorage.getItem(PORTAL_STORAGE_KEY) === adminUser?.id) {
      localStorage.removeItem(PORTAL_STORAGE_KEY);
    }
    setAdminUser(null);
    setPartners([]);
  };

  const handlePartnerDecision = async (
    partnerId: string,
    action: "APPROVE" | "REJECT"
  ) => {
    if (!adminUser) return;
    setActionId(partnerId + action);
    try {
      const res = await fetch("/api/admin/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUserId: adminUser.id,
          partnerId,
          action,
        }),
      });
      if (res.ok) {
        await loadOverview(adminUser.id);
      }
    } finally {
      setActionId(null);
    }
  };

  const handleBookingDecision = async (
    bookingId: string,
    action: "CONFIRM" | "REJECT"
  ) => {
    if (!adminUser) return;
    setActionId(bookingId + action);
    try {
      const res = await fetch("/api/partner/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorUserId: adminUser.id,
          bookingId,
          action,
        }),
      });
      if (res.ok) {
        await loadOverview(adminUser.id);
      }
    } finally {
      setActionId(null);
    }
  };

  if (!adminUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="surface-3d rounded-[34px] max-w-md w-full p-7 space-y-5">
          <div className="flex items-center justify-between">
            <BrandLogo compact />

            <Link
              href="/"
              className="btn-3d-cream px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Utama</span>
            </Link>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Admin"
              className="w-full px-4 py-3 rounded-2xl surface-3d-inset text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
            />
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kata Sandi"
              className="w-full px-4 py-3 rounded-2xl surface-3d-inset text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
            />

            {errorMsg && (
              <div className="rounded-xl bg-rose-50 text-rose-700 px-3.5 py-2 text-xs font-bold">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full btn-3d-teal py-3.5 rounded-2xl text-sm font-bold"
            >
              {busy ? "Memeriksa..." : "Masuk Admin"}
            </button>
          </form>

          <div className="pt-3 border-t border-ivory-200">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                handleLogin(undefined, "admin@onetriv.id", "admin123")
              }
              className="w-full btn-3d-cream py-2.5 rounded-2xl text-xs font-extrabold text-teal-800"
            >
              Masuk Akun Demo Admin (Juri)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pendingCount = partners.filter(
    (p) => p.approval_status === "PENDING"
  ).length;
  const totalRevenue = bookings
    .filter(
      (b) =>
        b.booking_status === "CONFIRMED" ||
        b.booking_status === "WAITING_PARTNER_CONFIRMATION"
    )
    .reduce((acc, b) => acc + b.total_price, 0);

  return (
    <div className="min-h-screen max-w-[1260px] mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Top Header with Full Marketplace Access Button */}
      <header className="surface-3d rounded-[30px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <BrandLogo compact />
          <div className="sm:pl-4 sm:border-l sm:border-ivory-300">
            <h1 className="font-serif text-xl font-bold text-ink-900">
              Dashboard Admin
            </h1>
            <p className="text-xs font-bold text-teal-700">
              Akses Penuh • {adminUser.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/"
            className="btn-3d-teal px-4 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Buka Marketplace & AI</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="btn-3d-cream px-4 py-2.5 rounded-2xl text-xs font-bold text-rose-700 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Mitra Menunggu", value: `${pendingCount} Pengajuan` },
          { label: "Total Paket", value: `${trips.length} Paket` },
          { label: "Total Pesanan", value: `${bookings.length} Pesanan` },
          { label: "Volume Transaksi", value: formatShortIDR(totalRevenue) },
        ].map((item) => (
          <Tilt3DCard
            key={item.label}
            maxTilt={4}
            className="surface-3d rounded-[26px] p-4"
          >
            <div className="text-xs font-bold text-ink-400">{item.label}</div>
            <div className="text-2xl font-extrabold text-ink-900 mt-1">
              {item.value}
            </div>
          </Tilt3DCard>
        ))}
      </div>

      {/* Navigation Tabs for Full Admin Access */}
      <div className="flex flex-wrap gap-2.5">
        {[
          {
            id: "approvals" as const,
            label: `Persetujuan Mitra (${pendingCount})`,
            icon: Building2,
          },
          {
            id: "packages" as const,
            label: `Semua Paket & Kuota (${trips.length})`,
            icon: Package,
          },
          {
            id: "bookings" as const,
            label: `Semua Pesanan (${bookings.length})`,
            icon: Ticket,
          },
          {
            id: "logs" as const,
            label: `Log AI Agent (${agentLogs.length})`,
            icon: Terminal,
          },
          {
            id: "users" as const,
            label: `Pengguna (${users.length})`,
            icon: Users,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-2 ${
                active ? "btn-3d-teal" : "btn-3d-cream"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PERSETUJUAN MITRA */}
      {activeTab === "approvals" && (
        <div className="surface-3d rounded-[30px] p-5 space-y-3">
          <h2 className="font-serif text-lg font-bold text-ink-900">
            Pengajuan Pendaftaran Mitra
          </h2>
          {partners.map((p) => (
            <div
              key={p.id}
              className="surface-3d-sub rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-ink-900">
                    <Building2 className="w-4 h-4 text-teal-700" />
                    {p.name}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                      p.approval_status === "PENDING"
                        ? "bg-amber-100 text-amber-900"
                        : p.approval_status === "APPROVED"
                          ? "bg-teal-100 text-teal-800"
                          : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {p.approval_status === "PENDING"
                      ? "Menunggu"
                      : p.approval_status === "APPROVED"
                        ? "Disetujui"
                        : "Ditolak"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-500">
                  {p.owner_name && (
                    <span className="inline-flex items-center gap-1">
                      <UserIcon className="w-3.5 h-3.5 text-teal-600" />
                      {p.owner_name} ({p.owner_email})
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-600" />
                    {p.city}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-teal-600" />
                    {p.contact_whatsapp}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  disabled={
                    Boolean(actionId) || p.approval_status === "APPROVED"
                  }
                  onClick={() => handlePartnerDecision(p.id, "APPROVE")}
                  className="btn-3d-teal px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Setujui</span>
                </button>

                <button
                  type="button"
                  disabled={
                    Boolean(actionId) || p.approval_status === "REJECTED"
                  }
                  onClick={() => handlePartnerDecision(p.id, "REJECT")}
                  className="btn-3d-cream px-4 py-2 rounded-xl text-xs font-bold text-rose-700 inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Tolak</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: SEMUA PAKET, JADWAL & KUOTA SELURUH MITRA */}
      {activeTab === "packages" && (
        <PartnerDashboard
          activeUser={adminUser}
          users={users}
          partners={partners}
          trips={trips}
          bookings={bookings}
          onSwitchUser={() => {}}
          onRefreshState={() => loadOverview(adminUser.id)}
        />
      )}

      {/* TAB 3: SEMUA PESANAN */}
      {activeTab === "bookings" && (
        <div className="surface-3d rounded-[30px] p-5 space-y-3">
          <h2 className="font-serif text-lg font-bold text-ink-900">
            Seluruh Pesanan Marketplace
          </h2>
          {bookings.map((b) => (
            <div
              key={b.id}
              className="surface-3d-sub rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold bg-ink-900 text-white px-2 py-0.5 rounded-md">
                    {b.booking_code}
                  </span>
                  <span className="font-extrabold text-sm text-ink-900">
                    {b.trip_title}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 font-bold">
                    {b.booking_status}
                  </span>
                </div>
                <div className="text-ink-500 font-semibold">
                  Pemesan: {b.contact_name} ({b.pax_count} org) • Mitra:{" "}
                  {b.partner_name} • Jadwal: {formatDateID(b.start_date)} •{" "}
                  <strong className="text-teal-700">
                    {formatIDR(b.total_price)}
                  </strong>
                </div>
              </div>

              {b.booking_status === "WAITING_PARTNER_CONFIRMATION" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(actionId)}
                    onClick={() => handleBookingDecision(b.id, "CONFIRM")}
                    className="btn-3d-teal px-3.5 py-1.5 rounded-xl text-xs font-bold"
                  >
                    Konfirmasi
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(actionId)}
                    onClick={() => handleBookingDecision(b.id, "REJECT")}
                    className="btn-3d-cream px-3.5 py-1.5 rounded-xl text-xs font-bold text-rose-700"
                  >
                    Tolak
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: LOG AI AGENT */}
      {activeTab === "logs" && (
        <div className="surface-3d rounded-[30px] p-5 space-y-3">
          <h2 className="font-serif text-lg font-bold text-ink-900">
            Riwayat Agent Action Log
          </h2>
          {agentLogs.length === 0 ? (
            <div className="text-xs text-ink-400 py-6 text-center font-bold">
              Belum ada aktivitas AI Agent.
            </div>
          ) : (
            agentLogs.map((lg) => (
              <div
                key={lg.id}
                className="surface-3d-sub rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="font-extrabold text-ink-900 truncate">
                    &ldquo;{lg.user_goal}&rdquo;
                  </div>
                  <div className="text-ink-500 font-semibold">
                    {lg.tool_calls.length} fungsi dipanggil (
                    {lg.tool_calls.map((t) => t.tool_name).join(", ") || "-"})
                    {lg.offer_token ? ` • Token: ${lg.offer_token}` : ""}
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-ivory-200 font-extrabold text-ink-800">
                  {lg.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: DAFTAR PENGGUNA */}
      {activeTab === "users" && (
        <div className="surface-3d rounded-[30px] p-5 space-y-2.5">
          <h2 className="font-serif text-lg font-bold text-ink-900">
            Daftar Akun Terdaftar
          </h2>
          {users.map((u) => (
            <div
              key={u.id}
              className="surface-3d-sub rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div>
                <span className="font-extrabold text-ink-900">{u.name}</span>
                <span className="text-ink-500 font-semibold"> • {u.email}</span>
                {u.partner_name && (
                  <span className="text-teal-700 font-bold">
                    {" "}
                    ({u.partner_name})
                  </span>
                )}
              </div>
              <span className="px-3 py-1 rounded-full bg-teal-50 text-teal-800 font-extrabold">
                {u.role}
                {u.partner_approval_status
                  ? ` • ${u.partner_approval_status}`
                  : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
