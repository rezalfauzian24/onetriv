"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Compass,
  MapPin,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { AnimatedMascotCanvas } from "@/components/AnimatedMascotCanvas";
import { BrandLogo } from "@/components/BrandLogo";
import {
  NUSANTARA_SLIDES,
  RealOceanBackdrop,
} from "@/components/RealOceanBackdrop";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import { User } from "@/lib/types";

export function WelcomeAuthView({
  onAuthenticated,
}: {
  onAuthenticated: (user: User) => void;
}) {
  const [selectedRole, setSelectedRole] = useState<"TRAVELER" | "PARTNER">(
    "TRAVELER"
  );
  const [mode, setMode] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cheerSignal, setCheerSignal] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [city, setCity] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  // Auto-cycle across Indonesia's islands & iconic landmarks every 6.5s
  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % NUSANTARA_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  const triggerMascotCheer = () => {
    setCheerSignal((n) => n + 1);
  };

  const handleQuickDemo = async (demoEmail: string, demoPassword = "demo123") => {
    setBusy(true);
    setErrorMsg(null);
    triggerMascotCheer();
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, password: demoPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal masuk akun demo.");
        return;
      }
      onAuthenticated(data.user);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    triggerMascotCheer();

    try {
      if (mode === "LOGIN") {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            expectedRole: selectedRole,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Gagal masuk.");
          return;
        }
        onAuthenticated(data.user);
      } else {
        const payload =
          selectedRole === "TRAVELER"
            ? {
                role: "TRAVELER",
                name,
                email,
                password,
              }
            : {
                role: "PARTNER",
                ownerName: name,
                email,
                password,
                businessName,
                city,
                whatsapp,
              };

        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Gagal mendaftar.");
          return;
        }
        onAuthenticated(data.user);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative isolate min-h-screen overflow-hidden flex flex-col justify-between">
      {/* ====================================================================
          WONDERFUL INDONESIA MULTI-LANDMARK LIVING BACKDROP
         ==================================================================== */}
      <RealOceanBackdrop activeIndex={slideIdx} />

      {/* FOREGROUND UI CONTENT */}
      <div className="relative z-10 w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 flex flex-col justify-between gap-4">
        {/* Top Brand Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="glass-3d-panel px-4 py-2.5 rounded-2xl">
            <BrandLogo />
          </div>

          <Link
            href="/admin"
            className="btn-3d-cream px-4 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
            <span>Halaman Admin</span>
          </Link>
        </header>

        {/* EQUAL-SIZE 2-COLUMN MAIN CARDS */}
        <main className="grid lg:grid-cols-2 gap-6 items-stretch">
          {/* LEFT CARD: Mascot Diorama */}
          <Tilt3DCard
            maxTilt={3}
            className="h-full glass-3d-panel rounded-[34px] p-3.5 flex flex-col justify-between gap-3"
          >
            <div
              onClick={triggerMascotCheer}
              className="relative flex-1 min-h-[360px] lg:min-h-0 w-full rounded-[24px] overflow-hidden photo-3d select-none cursor-pointer bg-[#88C9E8]"
            >
              <div className="lg:absolute lg:inset-0 w-full h-full">
                <AnimatedMascotCanvas cheerSignal={cheerSignal} />
              </div>

              <div className="absolute top-3 left-3 z-20 pointer-events-none">
                <span className="px-3 py-1 rounded-full bg-white/95 text-ink-900 text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-md">
                  <MapPin className="w-3.5 h-3.5 text-teal-600" />
                  <span>Open Trip Darat & Kepulauan</span>
                </span>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-ink-900/80 via-ink-900/25 to-transparent z-20" />
              <div className="pointer-events-none absolute bottom-3 left-4 right-4 z-20 text-white">
                <h1 className="font-serif text-xl sm:text-2xl font-bold leading-tight drop-shadow">
                  Selamat Datang di ONE TRIV
                </h1>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center flex-shrink-0">
              <div className="surface-3d-sub rounded-2xl py-2 px-2">
                <div className="text-[11px] font-extrabold text-teal-800">
                  Kuota Real-Time
                </div>
              </div>
              <div className="surface-3d-sub rounded-2xl py-2 px-2">
                <div className="text-[11px] font-extrabold text-teal-800">
                  Cuaca ≤16 Hari
                </div>
              </div>
              <div className="surface-3d-sub rounded-2xl py-2 px-2">
                <div className="text-[11px] font-extrabold text-teal-800">
                  Mitra Terpusat
                </div>
              </div>
            </div>
          </Tilt3DCard>

          {/* RIGHT CARD: Role Selector + Login/Register + Demo Buttons */}
          <Tilt3DCard
            maxTilt={3}
            className="h-full glass-3d-panel rounded-[34px] p-5 sm:p-6 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3.5">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-ink-600 mb-2">
                  Pilih Peran Masuk
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole("TRAVELER");
                      setErrorMsg(null);
                      triggerMascotCheer();
                    }}
                    className={`p-3.5 rounded-[22px] text-left flex items-center gap-3 ${
                      selectedRole === "TRAVELER"
                        ? "btn-3d-teal"
                        : "btn-3d-cream"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        selectedRole === "TRAVELER"
                          ? "bg-white/20 text-white"
                          : "bg-teal-50 text-teal-700"
                      }`}
                    >
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold">Wisatawan</div>
                      <div
                        className={`text-[11px] font-semibold ${
                          selectedRole === "TRAVELER"
                            ? "text-teal-100"
                            : "text-ink-400"
                        }`}
                      >
                        Cari & pesan trip
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole("PARTNER");
                      setErrorMsg(null);
                      triggerMascotCheer();
                    }}
                    className={`p-3.5 rounded-[22px] text-left flex items-center gap-3 ${
                      selectedRole === "PARTNER"
                        ? "btn-3d-teal"
                        : "btn-3d-cream"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        selectedRole === "PARTNER"
                          ? "bg-white/20 text-white"
                          : "bg-teal-50 text-teal-700"
                      }`}
                    >
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold">Mitra</div>
                      <div
                        className={`text-[11px] font-semibold ${
                          selectedRole === "PARTNER"
                            ? "text-teal-100"
                            : "text-ink-400"
                        }`}
                      >
                        Operator open trip
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="surface-3d-inset p-1.5 rounded-2xl grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMode("LOGIN");
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold transition ${
                    mode === "LOGIN"
                      ? "bg-white text-ink-900 shadow"
                      : "text-ink-600"
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("REGISTER");
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold transition ${
                    mode === "REGISTER"
                      ? "bg-white text-ink-900 shadow"
                      : "text-ink-600"
                  }`}
                >
                  {selectedRole === "TRAVELER"
                    ? "Daftar Wisatawan"
                    : "Daftar Mitra"}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-2.5">
                {mode === "REGISTER" && (
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      selectedRole === "TRAVELER"
                        ? "Nama Lengkap"
                        : "Nama Penanggung Jawab"
                    }
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/95 border border-white shadow-inner text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
                  />
                )}

                {mode === "REGISTER" && selectedRole === "PARTNER" && (
                  <>
                    <input
                      required
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Nama Usaha Open Trip"
                      className="w-full px-4 py-2.5 rounded-2xl bg-white/95 border border-white shadow-inner text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <input
                        required
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Kota Operasional"
                        className="w-full px-4 py-2.5 rounded-2xl bg-white/95 border border-white shadow-inner text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
                      />
                      <input
                        required
                        type="text"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="No. WhatsApp Usaha"
                        className="w-full px-4 py-2.5 rounded-2xl bg-white/95 border border-white shadow-inner text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                  </>
                )}

                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Alamat Email"
                  className="w-full px-4 py-2.5 rounded-2xl bg-white/95 border border-white shadow-inner text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
                />

                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kata Sandi"
                  className="w-full px-4 py-2.5 rounded-2xl bg-white/95 border border-white shadow-inner text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-600"
                />

                {mode === "REGISTER" && (
                  <div className="text-[11px] font-bold text-teal-800 bg-teal-50/95 px-3.5 py-2 rounded-xl">
                    {selectedRole === "TRAVELER"
                      ? "• Wisatawan: Daftar lalu langsung masuk."
                      : "• Mitra: Berstatus menunggu hingga disetujui Admin."}
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-xl bg-rose-50 text-rose-700 px-3.5 py-2 text-xs font-bold">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full btn-3d-teal py-3 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span>
                    {busy
                      ? "Memproses..."
                      : mode === "LOGIN"
                        ? `Masuk sebagai ${
                            selectedRole === "TRAVELER" ? "Wisatawan" : "Mitra"
                          }`
                        : selectedRole === "TRAVELER"
                          ? "Daftar & Langsung Masuk"
                          : "Ajukan Pendaftaran Mitra"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>

            <div className="pt-3 border-t border-ink-900/10 space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
                Akses Cepat Akun Demo (Juri)
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemo("rezal@nusaputra.ac.id")}
                  className="btn-3d-cream px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <UserIcon className="w-3.5 h-3.5 text-teal-700" />
                  <span>Demo Wisatawan</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemo("arbi@bajophinisi.id")}
                  className="btn-3d-cream px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Building2 className="w-3.5 h-3.5 text-teal-700" />
                  <span>Demo Mitra (Disetujui)</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleQuickDemo("wawe@purbalinggatour.id")}
                  className="btn-3d-cream px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Building2 className="w-3.5 h-3.5 text-amber-600" />
                  <span>Demo Mitra (Menunggu)</span>
                </button>
              </div>
            </div>
          </Tilt3DCard>
        </main>

        <footer className="text-center text-xs font-extrabold text-white/95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]">
          ONE TRIV • Jelajah Open Trip Kepulauan Indonesia • 2026
        </footer>
      </div>
    </div>
  );
}
