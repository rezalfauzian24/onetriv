"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  ChevronRight,
  Clock,
  Compass,
  Headphones,
  Heart,
  Home,
  KeyRound,
  LogOut,
  Map,
  MapPin,
  Plane,
  RefreshCw,
  Search,
  Send,
  Ticket,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { AiConciergeWorkspace } from "@/components/AiConciergeWorkspace";
import { BookingsView } from "@/components/BookingsView";
import { BrandLogo } from "@/components/BrandLogo";
import { IslandMapCard } from "@/components/IslandMapCard";
import { MidtransSandboxModal } from "@/components/MidtransSandboxModal";
import { PartnerDashboard } from "@/components/PartnerDashboard";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import { TripDetailModal } from "@/components/TripDetailModal";
import { WeatherWidget } from "@/components/WeatherWidget";
import { WelcomeAuthView } from "@/components/WelcomeAuthView";
import {
  createScenicFallbackSvg,
  formatDateID,
  formatIDR,
  formatShortIDR,
} from "@/lib/format";
import {
  AgentLogRecord,
  BookingRecord,
  Partner,
  Trip,
  User,
} from "@/lib/types";

type ActiveTab = "home" | "explore" | "ai" | "bookings" | "saved" | "partner";

const SESSION_STORAGE_KEY = "onetriv_portal_user_id";

export default function OneTrivApp() {
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [sessionHydrated, setSessionHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [activeUser, setActiveUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [savedTripIds, setSavedTripIds] = useState<string[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentLogRecord[]>([]);
  const [activeLog, setActiveLog] = useState<AgentLogRecord | null>(null);
  const [hasServerGeminiKey, setHasServerGeminiKey] = useState(false);
  const [customApiKey, setCustomApiKey] = useState("");
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);

  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [topSearchInput, setTopSearchInput] = useState("");
  const [heroAiInput, setHeroAiInput] = useState(
    "Labuan Bajo 3 hari 2 malam untuk 2 orang akhir bulan ini, maks Rp6 juta, snorkeling"
  );
  const [pendingAiPrompt, setPendingAiPrompt] = useState("");
  const [catalogRegionFilter, setCatalogRegionFilter] = useState("ALL");
  const [catalogProvinceFilter, setCatalogProvinceFilter] = useState("ALL");
  const [selectedTripModal, setSelectedTripModal] = useState<Trip | null>(null);
  const [paymentModalBooking, setPaymentModalBooking] =
    useState<BookingRecord | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(false);

  useEffect(() => {
    const savedId = localStorage.getItem(SESSION_STORAGE_KEY);
    if (savedId) {
      setSessionUserId(savedId);
    }
    setSessionHydrated(true);
  }, []);

  const fetchBootstrap = useCallback(async (targetUserId: string) => {
    setLoadingBootstrap(true);
    try {
      const res = await fetch(
        `/api/bootstrap?userId=${encodeURIComponent(targetUserId)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setActiveUser(data.activeUser || null);
      setUsers(data.users || []);
      setPartners(data.partners || []);
      setTrips(data.trips || []);
      setSavedTripIds(data.savedTripIds || []);
      setBookings(data.bookings || []);
      setAgentLogs(data.agentLogs || []);
      setHasServerGeminiKey(Boolean(data.hasServerGeminiKey));
      if (data.activeUser?.role === "PARTNER") {
        setActiveTab("partner");
      }
      if (data.agentLogs?.length > 0) {
        setActiveLog((prev) => {
          if (!prev) return data.agentLogs[0];
          const updated = data.agentLogs.find(
            (l: AgentLogRecord) => l.id === prev.id
          );
          return updated || data.agentLogs[0];
        });
      }
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    if (sessionUserId) {
      fetchBootstrap(sessionUserId);
    }
  }, [sessionUserId, fetchBootstrap]);

  const handleAuthenticated = (user: User) => {
    localStorage.setItem(SESSION_STORAGE_KEY, user.id);
    setActiveUser(user);
    setSessionUserId(user.id);
    setActiveTab(user.role === "PARTNER" ? "partner" : "home");
  };

  const handleLogout = () => {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem("onetriv_admin_session");
    setSessionUserId(null);
    setActiveUser(null);
    setActiveTab("home");
  };

  const featuredTrips = useMemo(() => {
    const feat = trips.filter((t) => t.featured);
    return feat.length > 0 ? feat : trips.slice(0, 3);
  }, [trips]);

  const currentFeatured =
    featuredTrips[featuredIndex % Math.max(1, featuredTrips.length)];

  const upcomingBooking = useMemo(
    () =>
      bookings.find(
        (b) =>
          b.booking_status === "SLOT_HELD" ||
          b.booking_status === "CONFIRMED" ||
          b.booking_status === "WAITING_PARTNER_CONFIRMATION"
      ) || bookings[0],
    [bookings]
  );

  if (!sessionHydrated) {
    return null;
  }

  // 1. HALAMAN SELAMAT DATANG (Wisatawan / Mitra)
  if (!sessionUserId || !activeUser) {
    if (sessionUserId && loadingBootstrap) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <div className="w-8 h-8 border-3 border-teal-600/30 border-t-teal-600 rounded-full animate-spin" />
        </div>
      );
    }
    return <WelcomeAuthView onAuthenticated={handleAuthenticated} />;
  }

  // 2. GERBANG MITRA BELUM DISETUJUI ADMIN (Status PENDING atau REJECTED)
  if (
    activeUser.role === "PARTNER" &&
    activeUser.partner_approval_status !== "APPROVED"
  ) {
    const isRejected = activeUser.partner_approval_status === "REJECTED";
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="surface-3d rounded-[34px] max-w-lg w-full p-7 text-center space-y-5">
          <div
            className={`w-16 h-16 rounded-3xl mx-auto flex items-center justify-center shadow-md ${
              isRejected
                ? "bg-rose-100 text-rose-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {isRejected ? (
              <XCircle className="w-8 h-8" />
            ) : (
              <Clock className="w-8 h-8" />
            )}
          </div>

          <div className="space-y-1">
            <span
              className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold ${
                isRejected
                  ? "bg-rose-100 text-rose-800"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              {isRejected ? "Pendaftaran Ditolak" : "Status: Menunggu"}
            </span>
            <h1 className="font-serif text-2xl font-bold text-ink-900 pt-1">
              {isRejected
                ? "Pengajuan Mitra Belum Disetujui"
                : "Menunggu Persetujuan Admin"}
            </h1>
            <p className="text-xs font-semibold text-ink-500">
              {isRejected
                ? "Silakan hubungi pengelola atau daftar dengan data usaha yang sesuai."
                : "Dashboard Mitra baru dapat dibuka setelah pengajuan usaha Anda disetujui Admin."}
            </p>
          </div>

          <div className="surface-3d-sub rounded-2xl p-4 text-left space-y-1.5 text-xs font-bold text-ink-800">
            <div className="flex justify-between">
              <span className="text-ink-400">Nama Usaha</span>
              <span>{activeUser.partner_name || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-400">Kota</span>
              <span>{activeUser.partner_city || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-400">WhatsApp</span>
              <span>{activeUser.partner_whatsapp || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-400">Penanggung Jawab</span>
              <span>{activeUser.name}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fetchBootstrap(activeUser.id)}
              className="btn-3d-teal px-5 py-3 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cek Status Persetujuan</span>
            </button>

            <Link
              href="/admin"
              className="btn-3d-cream px-4 py-3 rounded-2xl text-xs font-bold text-teal-800"
            >
              Buka Halaman Admin
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="btn-3d-cream px-4 py-3 rounded-2xl text-xs font-bold text-rose-700 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. DASHBOARD KHUSUS MITRA YANG SUDAH DISETUJUI
  if (activeUser.role === "PARTNER") {
    return (
      <div className="min-h-screen max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="surface-3d px-3.5 py-2 rounded-2xl">
              <BrandLogo compact />
            </div>
            <div className="hidden sm:block pl-2 border-l border-ivory-300">
              <div className="font-serif text-lg font-bold text-ink-900">
                Halo, {activeUser.name.split(" ")[0]}
              </div>
              <div className="text-xs font-bold text-teal-700">
                Mitra Terverifikasi • {activeUser.partner_name}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="btn-3d-cream px-4 py-2.5 rounded-full text-xs font-bold text-rose-700 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </header>

        <PartnerDashboard
          activeUser={activeUser}
          users={users}
          partners={partners}
          trips={trips}
          bookings={bookings}
          onSwitchUser={(uid) => handleAuthenticated(users.find((u) => u.id === uid)!)}
          onRefreshState={() => fetchBootstrap(activeUser.id)}
        />
      </div>
    );
  }

  // 4. PORTAL WISATAWAN (Island 3D Bento Marketplace)
  const handleToggleSave = async (tripId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const res = await fetch("/api/saved", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: activeUser.id, tripId }),
    });
    if (res.ok) {
      const data = await res.json();
      setSavedTripIds(data.savedTripIds || []);
    }
  };

  const handleRunAiGoal = async (goal: string) => {
    setPendingAiPrompt(goal);
    setActiveTab("ai");
    const res = await fetch("/api/agent/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: activeUser.id,
        goal,
        customApiKey: customApiKey || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok && data.log) {
      setActiveLog(data.log);
      await fetchBootstrap(activeUser.id);
      setActiveLog(data.log);
    }
  };

  const handleTopSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = topSearchInput.trim();
    if (!q) return;
    if (q.split(/\s+/).length >= 4) {
      handleRunAiGoal(q);
    } else {
      setCatalogRegionFilter("ALL");
      setCatalogProvinceFilter("ALL");
      setActiveTab("explore");
    }
  };

  const allProvinces = Array.from(new Set(trips.map((t) => t.province))).sort(
    (a, b) => a.localeCompare(b, "id-ID")
  );

  const filteredCatalogTrips = trips.filter((t) => {
    if (
      catalogRegionFilter !== "ALL" &&
      !t.island_region
        .toLowerCase()
        .includes(catalogRegionFilter.toLowerCase())
    ) {
      return false;
    }
    if (
      catalogProvinceFilter !== "ALL" &&
      t.province.toLowerCase() !== catalogProvinceFilter.toLowerCase() &&
      !t.destination.toLowerCase().includes(catalogProvinceFilter.toLowerCase())
    ) {
      return false;
    }
    if (topSearchInput.trim() && activeTab === "explore") {
      const q = topSearchInput.toLowerCase();
      const hay = `${t.title} ${t.destination} ${t.province} ${t.island_region} ${t.activities.join(
        " "
      )}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const savedTripsList = trips.filter((t) => savedTripIds.includes(t.id));
  const notificationCount = bookings.filter(
    (b) => b.booking_status === "SLOT_HELD"
  ).length;
  const firstName = activeUser.name.split(" ")[0];

  return (
    <div className="min-h-screen pb-28 relative overflow-x-hidden">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-5">
        {/* TOP HEADER */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="surface-3d px-3.5 py-2 rounded-2xl">
              <BrandLogo compact onClick={() => setActiveTab("home")} />
            </div>

            <div className="pl-1 sm:pl-3 sm:border-l sm:border-ivory-300">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink-900 tracking-tight">
                Halo, {firstName}
              </h1>
              <p className="text-xs text-ink-500 font-medium">
                Siap merencanakan perjalanan open trip berikutnya?
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form
              onSubmit={handleTopSearchSubmit}
              className="relative flex-1 sm:flex-initial sm:w-64"
            >
              <Search className="w-4 h-4 text-ink-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={topSearchInput}
                onChange={(e) => setTopSearchInput(e.target.value)}
                placeholder="Search destinations..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full surface-3d-sub text-xs font-semibold text-ink-900 outline-none focus:ring-2 focus:ring-teal-600"
              />
            </form>

            <button
              type="button"
              onClick={() => setShowApiKeyModal(true)}
              title="API Key"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition ${
                hasServerGeminiKey || customApiKey
                  ? "btn-3d-teal"
                  : "btn-3d-cream"
              }`}
            >
              <KeyRound className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("bookings")}
              className="relative w-10 h-10 rounded-full btn-3d-cream flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
              {notificationCount > 0 && (
                <span className="absolute top-1.5 right-2 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>

            {activeUser.role === "ADMIN" && (
              <Link
                href="/admin"
                className="px-3.5 py-2.5 rounded-full btn-3d-teal text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Panel Admin</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title="Keluar ke Halaman Selamat Datang"
              className="px-3.5 py-2.5 rounded-full btn-3d-cream text-xs font-bold text-rose-700 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* 3D LEFT RAIL + MAIN STAGE */}
        <div className="flex gap-5 items-start">
          <aside className="hidden md:flex flex-col gap-3.5 w-[76px] flex-shrink-0 sticky top-6">
            {[
              { id: "home" as const, label: "Home", icon: Home },
              { id: "explore" as const, label: "Explore", icon: Compass },
              { id: "ai" as const, label: "Plan", icon: Send },
              { id: "bookings" as const, label: "Trips", icon: Map },
              { id: "saved" as const, label: "Saved", icon: Heart },
              ...(activeUser.role === "ADMIN"
                ? [{ id: "partner" as const, label: "Mitra", icon: Building2 }]
                : []),
            ].map((nav) => {
              const Icon = nav.icon;
              const isActive = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`w-full py-3.5 px-2 rounded-[24px] flex flex-col items-center justify-center gap-1.5 ${
                    isActive ? "btn-3d-teal" : "btn-3d-cream text-ink-700"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-bold">{nav.label}</span>
                </button>
              );
            })}
          </aside>

          <main className="flex-1 min-w-0">
            {activeTab === "home" ? (
              <div className="space-y-6">
                <div className="grid lg:grid-cols-12 gap-6 items-stretch">
                  {/* LEFT 7 COLS */}
                  <div className="lg:col-span-7 flex flex-col justify-between rounded-[36px] relative overflow-hidden min-h-[640px] shadow-[0_28px_54px_-16px_rgba(20,42,40,0.28)] border-2 border-white">
                    <img
                      src={
                        currentFeatured?.hero_image ||
                        "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1400&q=85"
                      }
                      alt="Island Backdrop"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src =
                          createScenicFallbackSvg("Bali", 0);
                      }}
                      className="absolute inset-0 w-full h-full object-cover scale-105 transition-all duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-[#F4F2EC]/95 via-transparent to-ink-900/65" />

                    {currentFeatured && (
                      <Tilt3DCard
                        maxTilt={4}
                        className="relative z-10 m-4 sm:m-5 surface-3d rounded-[30px] p-5 sm:p-6"
                      >
                        <div className="flex flex-col sm:flex-row gap-5 items-center">
                          <div className="flex-1 space-y-3 w-full">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-ink-400">
                                FEATURED DESTINATION
                              </span>
                              <div className="flex gap-1.5">
                                {featuredTrips.map((ft, idx) => (
                                  <button
                                    key={ft.id}
                                    type="button"
                                    onClick={() => setFeaturedIndex(idx)}
                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold transition ${
                                      idx ===
                                      featuredIndex % featuredTrips.length
                                        ? "bg-teal-600 text-white shadow"
                                        : "bg-ivory-200 text-ink-600"
                                    }`}
                                  >
                                    {ft.destination}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div>
                              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-ink-900">
                                {currentFeatured.destination}
                              </h2>
                              <p className="text-sm text-ink-500 font-semibold mt-0.5">
                                {currentFeatured.destination === "Bali"
                                  ? "Island of Serenity"
                                  : currentFeatured.island_region}
                              </p>
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-1">
                              <div className="flex items-center gap-2">
                                <Plane className="w-4 h-4 text-teal-700 flex-shrink-0" />
                                <div>
                                  <div className="text-xs font-extrabold text-ink-900">
                                    {currentFeatured.duration_days} Days
                                  </div>
                                  <div className="text-[10px] text-ink-400 font-semibold">
                                    Trip Plan
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <Users className="w-4 h-4 text-teal-700 flex-shrink-0" />
                                <div>
                                  <div className="text-xs font-extrabold text-ink-900">
                                    {currentFeatured.next_schedule
                                      ?.available_quota ?? 8}{" "}
                                    Slot
                                  </div>
                                  <div className="text-[10px] text-ink-400 font-semibold">
                                    Tersedia
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <UserCheck className="w-4 h-4 text-teal-700 flex-shrink-0" />
                                <div>
                                  <div className="text-xs font-extrabold text-ink-900">
                                    Local
                                  </div>
                                  <div className="text-[10px] text-ink-400 font-semibold">
                                    Guide
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="pt-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedTripModal(currentFeatured)
                                }
                                className="btn-3d-teal px-6 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2"
                              >
                                <span>Explore Now</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div
                            onClick={() => setSelectedTripModal(currentFeatured)}
                            className="relative w-full sm:w-44 h-48 rounded-2xl overflow-hidden photo-3d flex-shrink-0 cursor-pointer group"
                          >
                            <img
                              src={
                                currentFeatured.gallery?.[0] ||
                                currentFeatured.hero_image
                              }
                              alt={currentFeatured.title}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src =
                                  createScenicFallbackSvg(
                                    currentFeatured.destination,
                                    1
                                  );
                              }}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            />
                            <div className="absolute bottom-2.5 left-2.5 right-2.5 px-2.5 py-1 rounded-full bg-white text-[10px] font-bold text-ink-900 flex items-center justify-center gap-1 shadow-md">
                              <MapPin className="w-3 h-3 text-teal-600" />
                              <span className="truncate">
                                {currentFeatured.destination}, Indonesia
                              </span>
                            </div>
                          </div>
                        </div>
                      </Tilt3DCard>
                    )}

                    <div className="relative z-10 p-5 mt-auto space-y-3">
                      <div className="inline-block rounded-2xl bg-gradient-to-b from-[#4C3625] to-[#2F2015] border-2 border-[#7C5B40] px-4 py-2.5 text-ivory-100 shadow-[0_12px_24px_rgba(0,0,0,0.45),inset_0_1px_2px_rgba(255,255,255,0.25)]">
                        <div className="font-serif text-sm font-bold tracking-widest uppercase text-amber-200">
                          {currentFeatured?.destination || "BALI"}
                        </div>
                        <div className="text-[10px] tracking-wider uppercase text-ivory-200 font-semibold">
                          GOOD VIBES • BIGGER ADVENTURES
                        </div>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (heroAiInput.trim()) {
                            handleRunAiGoal(heroAiInput.trim());
                          }
                        }}
                        className="surface-3d rounded-2xl p-2 flex gap-2 items-center"
                      >
                        <input
                          type="text"
                          value={heroAiInput}
                          onChange={(e) => setHeroAiInput(e.target.value)}
                          placeholder="Tulis rencana trip..."
                          className="flex-1 px-3.5 py-2 rounded-xl bg-transparent text-xs font-semibold text-ink-900 outline-none"
                        />
                        <button
                          type="submit"
                          className="btn-3d-teal px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 flex-shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Cek Trip</span>
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* RIGHT 5 COLS */}
                  <div className="lg:col-span-5 flex flex-col justify-between gap-5">
                    <WeatherWidget
                      selectedDestination={currentFeatured?.destination}
                      onDestinationChange={(dest) => {
                        const idx = featuredTrips.findIndex((t) =>
                          t.destination
                            .toLowerCase()
                            .includes(dest.toLowerCase())
                        );
                        if (idx >= 0) setFeaturedIndex(idx);
                      }}
                    />

                    <IslandMapCard
                      trips={trips}
                      onSelectDestination={(destOrProv) => {
                        setCatalogRegionFilter("ALL");
                        setCatalogProvinceFilter(destOrProv);
                        setActiveTab("explore");
                      }}
                      onAskAiForDestination={(prompt) =>
                        handleRunAiGoal(prompt)
                      }
                    />

                    <Tilt3DCard
                      maxTilt={5}
                      className="surface-3d rounded-[30px] p-5"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-serif text-lg font-bold text-ink-900">
                          Upcoming Trip
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab("bookings")}
                          className="inline-flex items-center gap-0.5 text-xs font-bold text-teal-700"
                        >
                          <span>See All</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {upcomingBooking ? (
                        <div
                          onClick={() => {
                            if (upcomingBooking.booking_status === "SLOT_HELD") {
                              setPaymentModalBooking(upcomingBooking);
                            } else {
                              setActiveTab("bookings");
                            }
                          }}
                          className="flex items-center gap-3.5 cursor-pointer group"
                        >
                          <img
                            src={upcomingBooking.trip_hero_image || ""}
                            alt={upcomingBooking.trip_title || "Trip"}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src =
                                createScenicFallbackSvg("Trip", 2);
                            }}
                            className="w-20 h-20 rounded-2xl object-cover photo-3d flex-shrink-0"
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="font-extrabold text-sm text-ink-900 truncate">
                              {upcomingBooking.trip_title}
                            </div>
                            <div className="text-xs font-semibold text-ink-500 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-teal-600" />
                              <span>
                                {formatDateID(upcomingBooking.start_date)}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-ink-500 flex items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <Users className="w-3.5 h-3.5 text-teal-600" />
                                {upcomingBooking.pax_count} People
                              </span>
                              <span className="inline-flex items-center gap-1 truncate">
                                <MapPin className="w-3.5 h-3.5 text-teal-600" />
                                {upcomingBooking.trip_destination}
                              </span>
                            </div>
                          </div>
                          <div className="w-9 h-9 rounded-full btn-3d-cream flex items-center justify-center flex-shrink-0">
                            <ChevronRight className="w-4 h-4" />
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-ink-400 py-4 text-center">
                          Belum ada jadwal aktif
                        </div>
                      )}
                    </Tilt3DCard>
                  </div>
                </div>

                {/* POPULAR EXPERIENCES */}
                <section className="surface-3d rounded-[34px] p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="font-serif text-xl sm:text-2xl font-bold text-ink-900">
                        Popular Experiences
                      </h2>
                      <p className="text-xs font-semibold text-teal-700 mt-0.5">
                        Tersedia paket open trip di seluruh {allProvinces.length} Provinsi Indonesia
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogRegionFilter("ALL");
                        setCatalogProvinceFilter("ALL");
                        setActiveTab("explore");
                      }}
                      className="btn-3d-cream px-4 py-2 rounded-full text-xs font-bold text-teal-800"
                    >
                      Lihat {allProvinces.length} Provinsi
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {trips.slice(0, 4).map((trip, idx) => {
                      const isSaved = savedTripIds.includes(trip.id);
                      return (
                        <Tilt3DCard
                          key={trip.id}
                          maxTilt={7}
                          onClick={() => setSelectedTripModal(trip)}
                          className="surface-3d-sub rounded-[26px] p-3 cursor-pointer group"
                        >
                          <div className="relative h-40 rounded-[20px] overflow-hidden photo-3d">
                            <img
                              src={trip.hero_image}
                              alt={trip.title}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src =
                                  createScenicFallbackSvg(trip.destination, idx);
                              }}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            />
                            <button
                              type="button"
                              onClick={(e) => handleToggleSave(trip.id, e)}
                              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center text-white"
                            >
                              <Heart
                                className={`w-4 h-4 ${
                                  isSaved ? "fill-rose-400 text-rose-400" : ""
                                }`}
                              />
                            </button>
                          </div>

                          <div className="pt-3 px-1">
                            <div className="font-extrabold text-sm text-ink-900 truncate">
                              {trip.destination} • {trip.category.split("&")[0]}
                            </div>
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-xs font-bold text-teal-700">
                                From {formatShortIDR(trip.price_per_pax)}
                              </span>
                              <span className="text-[11px] font-bold text-ink-400">
                                {trip.next_schedule?.available_quota ?? 0} slot
                              </span>
                            </div>
                          </div>
                        </Tilt3DCard>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : activeTab === "explore" ? (
              <div className="space-y-5">
                <div className="surface-3d rounded-[30px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-2xl font-bold text-ink-900">
                        Katalog Open Trip 38 Provinsi Indonesia
                      </h2>
                      <p className="text-xs font-bold text-teal-700 mt-0.5">
                        Menampilkan {filteredCatalogTrips.length} paket dari{" "}
                        {allProvinces.length} provinsi
                      </p>
                    </div>

                    {/* Dropdown Pilih Provinsi (38 Provinsi) */}
                    <select
                      aria-label="Pilih Provinsi"
                      value={catalogProvinceFilter}
                      onChange={(e) => setCatalogProvinceFilter(e.target.value)}
                      className="px-4 py-2.5 rounded-2xl btn-3d-cream text-xs font-extrabold text-ink-900 outline-none cursor-pointer"
                    >
                      <option value="ALL">
                        Semua Provinsi ({allProvinces.length} Provinsi)
                      </option>
                      {allProvinces.map((prov) => (
                        <option key={prov} value={prov}>
                          Provinsi {prov}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter 7 Gugus Kepulauan Indonesia */}
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: "ALL", label: "Semua Kepulauan" },
                      { id: "Sumatera", label: "Sumatera (10)" },
                      { id: "Jawa", label: "Jawa (6)" },
                      { id: "Bali", label: "Bali & Nusra (3)" },
                      { id: "Kalimantan", label: "Kalimantan (5)" },
                      { id: "Sulawesi", label: "Sulawesi (6)" },
                      { id: "Maluku", label: "Maluku (2)" },
                      { id: "Papua", label: "Papua (6)" },
                    ].map((rg) => (
                      <button
                        key={rg.id}
                        type="button"
                        onClick={() => {
                          setCatalogRegionFilter(rg.id);
                          setCatalogProvinceFilter("ALL");
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                          catalogRegionFilter === rg.id
                            ? "btn-3d-teal"
                            : "btn-3d-cream"
                        }`}
                      >
                        {rg.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredCatalogTrips.map((trip, idx) => {
                    const isSaved = savedTripIds.includes(trip.id);
                    return (
                      <Tilt3DCard
                        key={trip.id}
                        maxTilt={6}
                        onClick={() => setSelectedTripModal(trip)}
                        className="surface-3d rounded-[30px] p-4 cursor-pointer flex flex-col justify-between group"
                      >
                        <div>
                          <div className="relative h-48 rounded-[22px] overflow-hidden photo-3d">
                            <img
                              src={trip.hero_image}
                              alt={trip.title}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src =
                                  createScenicFallbackSvg(trip.destination, idx);
                              }}
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                            />
                            <button
                              type="button"
                              onClick={(e) => handleToggleSave(trip.id, e)}
                              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/35 backdrop-blur-sm flex items-center justify-center text-white"
                            >
                              <Heart
                                className={`w-4 h-4 ${
                                  isSaved ? "fill-rose-400 text-rose-400" : ""
                                }`}
                              />
                            </button>
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-teal-700/90 backdrop-blur-sm text-[10px] font-extrabold text-white shadow">
                              {trip.province}
                            </span>
                            <span className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-white text-xs font-extrabold text-teal-800 shadow">
                              {trip.duration_days}H{trip.duration_nights}M
                            </span>
                          </div>

                          <div className="pt-3.5 px-1">
                            <div className="text-[11px] font-bold text-ink-400">
                              {trip.destination} • ★ {trip.rating.toFixed(2)}
                            </div>
                            <h3 className="font-serif text-lg font-bold text-ink-900 truncate mt-0.5">
                              {trip.title}
                            </h3>
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-ivory-200 flex items-center justify-between px-1">
                          <div className="text-base font-extrabold text-teal-700">
                            {formatShortIDR(trip.price_per_pax)}
                            <span className="text-[11px] font-semibold text-ink-400">
                              /org
                            </span>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-extrabold">
                            Sisa {trip.next_schedule?.available_quota ?? 0} slot
                          </span>
                        </div>
                      </Tilt3DCard>
                    );
                  })}
                </div>
              </div>
            ) : activeTab === "ai" ? (
              <AiConciergeWorkspace
                activeUser={activeUser}
                agentLogs={agentLogs}
                activeLog={activeLog}
                customApiKey={customApiKey}
                hasServerGeminiKey={hasServerGeminiKey}
                initialPrompt={pendingAiPrompt}
                onRunGoal={handleRunAiGoal}
                onSelectLog={(lg) => setActiveLog(lg)}
                onHoldApprovedBooking={(bkg) => setPaymentModalBooking(bkg)}
                onRefreshState={() => fetchBootstrap(activeUser.id)}
              />
            ) : activeTab === "bookings" ? (
              <BookingsView
                bookings={bookings}
                onOpenPaymentModal={(b) => setPaymentModalBooking(b)}
                onGoToAiSearch={() => setActiveTab("ai")}
              />
            ) : activeTab === "partner" && activeUser.role === "ADMIN" ? (
              <PartnerDashboard
                activeUser={activeUser}
                users={users}
                partners={partners}
                trips={trips}
                bookings={bookings}
                onSwitchUser={() => {}}
                onRefreshState={() => fetchBootstrap(activeUser.id)}
              />
            ) : (
              <div className="space-y-5">
                <div className="surface-3d rounded-[30px] p-5">
                  <h2 className="font-serif text-2xl font-bold text-ink-900">
                    Tersimpan ({savedTripsList.length})
                  </h2>
                </div>
                {savedTripsList.length === 0 ? (
                  <div className="surface-3d rounded-[30px] p-12 text-center text-sm font-bold text-ink-400">
                    Belum ada paket tersimpan
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {savedTripsList.map((trip, idx) => (
                      <Tilt3DCard
                        key={trip.id}
                        maxTilt={5}
                        onClick={() => setSelectedTripModal(trip)}
                        className="surface-3d rounded-[28px] p-4 cursor-pointer"
                      >
                        <img
                          src={trip.hero_image}
                          alt={trip.title}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              createScenicFallbackSvg(trip.destination, idx);
                          }}
                          className="w-full h-44 rounded-2xl object-cover photo-3d"
                        />
                        <h3 className="font-serif text-lg font-bold text-ink-900 mt-3 truncate">
                          {trip.title}
                        </h3>
                        <div className="flex items-center justify-between mt-2 text-xs font-bold">
                          <span className="text-teal-700">
                            {formatIDR(trip.price_per_pax)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleToggleSave(trip.id, e)}
                            className="text-rose-600"
                          >
                            Hapus
                          </button>
                        </div>
                      </Tilt3DCard>
                    ))}
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* 3D FLOATING BOTTOM DOCK */}
      <div className="fixed bottom-4 left-4 right-4 z-40 pointer-events-none">
        <div className="max-w-[1380px] mx-auto flex items-end justify-between gap-4">
          <button
            type="button"
            onClick={() => setShowSupportModal(true)}
            className="pointer-events-auto hidden sm:flex flex-col items-center justify-center gap-1 w-[76px] py-3.5 rounded-[24px] btn-3d-teal"
          >
            <Headphones className="w-5 h-5" />
            <span className="text-[11px] font-bold">Support</span>
          </button>

          <div className="pointer-events-auto mx-auto surface-3d rounded-full px-6 sm:px-9 py-2.5 flex items-center gap-6 sm:gap-11">
            <button
              type="button"
              onClick={() => setActiveTab("explore")}
              className={`flex flex-col items-center gap-0.5 text-[11px] font-bold transition ${
                activeTab === "explore"
                  ? "text-teal-700"
                  : "text-ink-400 hover:text-ink-900"
              }`}
            >
              <Compass className="w-5 h-5" />
              <span>Explore</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className={`flex flex-col items-center gap-0.5 text-[11px] font-bold transition ${
                activeTab === "home"
                  ? "text-teal-700"
                  : "text-ink-400 hover:text-ink-900"
              }`}
            >
              <Calendar className="w-5 h-5" />
              <span>Itinerary</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ai")}
              title="Pencarian & Approval Gate"
              className="-mt-8 w-15 h-15 p-4 rounded-full orb-3d-teal text-white flex items-center justify-center ring-4 ring-[#F2EFE7]"
            >
              <Send className="w-6 h-6 -ml-0.5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("bookings")}
              className={`flex flex-col items-center gap-0.5 text-[11px] font-bold transition ${
                activeTab === "bookings"
                  ? "text-teal-700"
                  : "text-ink-400 hover:text-ink-900"
              }`}
            >
              <Ticket className="w-5 h-5" />
              <span>Bookings</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("saved")}
              className={`flex flex-col items-center gap-0.5 text-[11px] font-bold transition ${
                activeTab === "saved"
                  ? "text-teal-700"
                  : "text-ink-400 hover:text-ink-900"
              }`}
            >
              <Heart className="w-5 h-5" />
              <span>Saved</span>
            </button>
          </div>

          <div className="hidden sm:block w-[76px]" />
        </div>
      </div>

      {/* MODALS */}
      <TripDetailModal
        trip={selectedTripModal}
        activeUser={activeUser}
        onClose={() => setSelectedTripModal(null)}
        onAskAiWithTrip={(prompt) => handleRunAiGoal(prompt)}
        onBookingHeld={async (bkg) => {
          await fetchBootstrap(activeUser.id);
          setPaymentModalBooking(bkg);
        }}
      />

      <MidtransSandboxModal
        booking={paymentModalBooking}
        onClose={() => setPaymentModalBooking(null)}
        onCompleted={async () => {
          await fetchBootstrap(activeUser.id);
          setActiveTab("bookings");
        }}
      />

      {showApiKeyModal && (
        <div className="fixed inset-0 z-50 bg-ink-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-3d rounded-[30px] max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-ink-900">
                Gemini API Key
              </h3>
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="w-8 h-8 rounded-full btn-3d-cream flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="password"
              value={customApiKey}
              onChange={(e) => setCustomApiKey(e.target.value)}
              placeholder="GEMINI_API_KEY (opsional)"
              className="w-full px-3.5 py-2.5 rounded-xl surface-3d-inset text-xs font-semibold outline-none"
            />
            <button
              type="button"
              onClick={() => setShowApiKeyModal(false)}
              className="w-full btn-3d-teal py-2.5 rounded-xl text-xs font-bold"
            >
              Simpan
            </button>
          </div>
        </div>
      )}

      {showSupportModal && (
        <div className="fixed inset-0 z-50 bg-ink-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-3d rounded-[30px] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-ink-900">
                Alur Singkat ONE TRIV
              </h3>
              <button
                type="button"
                onClick={() => setShowSupportModal(false)}
                className="w-8 h-8 rounded-full btn-3d-cream flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="space-y-2.5 text-xs font-bold text-ink-800">
              <li className="surface-3d-sub rounded-xl p-3">
                1. Cari trip bahasa alami atau pilih dari katalog
              </li>
              <li className="surface-3d-sub rounded-xl p-3">
                2. Sistem cek kuota DB, cuaca ≤16 hari & hitung harga
              </li>
              <li className="surface-3d-sub rounded-xl p-3">
                3. Klik Setujui & Tahan Slot pada Approval Gate
              </li>
              <li className="surface-3d-sub rounded-xl p-3">
                4. Bayar via Midtrans Sandbox → Dikonfirmasi Mitra
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
