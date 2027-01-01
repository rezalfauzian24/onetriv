"use client";

import React, { useState } from "react";
import { ChevronRight, MapPin, Navigation, X } from "lucide-react";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import { createScenicFallbackSvg, formatShortIDR } from "@/lib/format";
import { Trip } from "@/lib/types";

const ARCHIPELAGO_PINS = [
  {
    id: "pin-bali",
    label: "Nusa Penida",
    destinationKey: "Bali",
    x: "23%",
    y: "66%",
    image:
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=300&q=80",
  },
  {
    id: "pin-bajo",
    label: "Labuan Bajo",
    destinationKey: "Labuan Bajo",
    x: "48%",
    y: "28%",
    image:
      "https://images.unsplash.com/photo-1516690561799-46d8f74f9abf?auto=format&fit=crop&w=300&q=80",
  },
  {
    id: "pin-raja",
    label: "Raja Ampat",
    destinationKey: "Raja Ampat",
    x: "76%",
    y: "47%",
    image:
      "https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?auto=format&fit=crop&w=300&q=80",
  },
];

export function IslandMapCard({
  trips,
  onSelectDestination,
  onAskAiForDestination,
}: {
  trips: Trip[];
  onSelectDestination: (destination: string) => void;
  onAskAiForDestination: (prompt: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [regionTab, setRegionTab] = useState("ALL");

  const modalTrips =
    regionTab === "ALL"
      ? trips
      : trips.filter((t) =>
          t.island_region.toLowerCase().includes(regionTab.toLowerCase())
        );

  return (
    <>
      <Tilt3DCard maxTilt={5} className="surface-3d rounded-[30px] p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-serif text-lg font-bold text-ink-900">
            Island Map
          </h3>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-0.5 text-xs font-bold text-teal-700 hover:text-teal-900"
          >
            <span>View All</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 3D Diorama Raised Topographic Archipelago Map */}
        <div className="relative h-56 w-full rounded-[24px] overflow-hidden bg-gradient-to-br from-[#62B9B2] via-[#3A8F88] to-[#1D5A55] shadow-[inset_0_4px_12px_rgba(0,0,0,0.22),0_8px_18px_rgba(24,55,52,0.12)] border-2 border-white">
          <svg
            viewBox="0 0 400 260"
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="none"
          >
            <defs>
              <filter id="island3dShadow" x="-15%" y="-15%" width="130%" height="140%">
                <feDropShadow dx="0" dy="8" stdDeviation="5" floodColor="#0B2E2B" floodOpacity="0.45" />
              </filter>
              <linearGradient id="landBase" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#92C98C" />
                <stop offset="100%" stopColor="#4F8A5B" />
              </linearGradient>
              <linearGradient id="landRidge" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#B8E0A3" />
                <stop offset="100%" stopColor="#639E6B" />
              </linearGradient>
            </defs>

            {/* Reef Lagoon Halo */}
            <ellipse cx="195" cy="145" rx="145" ry="88" fill="#A5E8DF" opacity="0.32" />

            {/* Extruded 3D Island Base + Ridge */}
            <g filter="url(#island3dShadow)">
              <path
                d="M68,134 C95,95 148,88 182,108 C216,128 248,104 284,126 C310,144 300,188 262,194 C215,202 185,176 142,185 C98,194 50,168 68,134 Z"
                fill="#396645"
                transform="translate(0, 6)"
              />
              <path
                d="M68,134 C95,95 148,88 182,108 C216,128 248,104 284,126 C310,144 300,188 262,194 C215,202 185,176 142,185 C98,194 50,168 68,134 Z"
                fill="url(#landBase)"
              />
              <path
                d="M100,136 C122,112 156,110 182,126 C208,140 238,124 258,138 C272,150 264,172 240,176 C205,180 176,162 140,168 C110,172 86,154 100,136 Z"
                fill="url(#landRidge)"
              />
            </g>

            {/* Secondary 3D Mini Islands */}
            <g filter="url(#island3dShadow)">
              <path
                d="M302,72 C322,62 348,72 352,92 C355,108 330,116 310,104 C294,96 288,80 302,72 Z"
                fill="url(#landBase)"
              />
              <path
                d="M46,194 C68,184 96,192 100,210 C104,225 78,234 56,224 C40,216 34,200 46,194 Z"
                fill="url(#landBase)"
              />
            </g>

            {/* 3D Curved Route Arcs */}
            <path
              d="M90,182 Q155,148 196,86 T310,124"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeDasharray="6 6"
              opacity="0.92"
            />
            <circle cx="202" cy="146" r="7" fill="#185450" stroke="#FFFFFF" strokeWidth="3" />
          </svg>

          {/* 3D Compass Orb */}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="absolute top-3 right-3 w-9 h-9 rounded-full btn-3d-cream flex items-center justify-center text-teal-700"
          >
            <Navigation className="w-3.5 h-3.5 fill-teal-700" />
          </button>

          {/* 3D Floating Photo Pins */}
          {ARCHIPELAGO_PINS.map((pin, idx) => (
            <button
              key={pin.id}
              type="button"
              onClick={() => onSelectDestination(pin.destinationKey)}
              style={{ left: pin.x, top: pin.y }}
              className="absolute -translate-x-1/2 -translate-y-1/2 group"
            >
              <div className="w-13 h-11 rounded-2xl overflow-hidden border-2 border-white shadow-[0_10px_18px_rgba(0,0,0,0.35)] mx-auto group-hover:-translate-y-1 transition">
                <img
                  src={pin.image}
                  alt={pin.label}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      createScenicFallbackSvg(pin.label, idx);
                  }}
                  className="w-12 h-10 object-cover"
                />
              </div>
              <div className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-[10px] font-bold text-ink-900 shadow-md whitespace-nowrap">
                <MapPin className="w-2.5 h-2.5 text-teal-600" />
                <span>{pin.label}</span>
              </div>
            </button>
          ))}

          {/* Tactile 3D Explore Map Button */}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full btn-3d-cream text-xs font-bold"
          >
            <Navigation className="w-3 h-3 text-teal-700" />
            <span>Explore Map</span>
          </button>
        </div>
      </Tilt3DCard>

      {expanded && (
        <div className="fixed inset-0 z-50 bg-ink-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-3d rounded-[32px] max-w-3xl w-full p-6 max-h-[86vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-ivory-200">
              <div>
                <h3 className="font-serif text-xl font-bold text-ink-900">
                  Peta Open Trip 38 Provinsi Indonesia
                </h3>
                <p className="text-xs font-semibold text-teal-700">
                  {modalTrips.length} paket ditampilkan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="w-9 h-9 rounded-full btn-3d-cream flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 mt-3.5">
              {[
                { id: "ALL", label: "Semua Kepulauan" },
                { id: "Sumatera", label: "Sumatera" },
                { id: "Jawa", label: "Jawa" },
                { id: "Bali", label: "Bali & Nusra" },
                { id: "Kalimantan", label: "Kalimantan" },
                { id: "Sulawesi", label: "Sulawesi" },
                { id: "Maluku", label: "Maluku" },
                { id: "Papua", label: "Papua" },
              ].map((rg) => (
                <button
                  key={rg.id}
                  type="button"
                  onClick={() => setRegionTab(rg.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                    regionTab === rg.id ? "btn-3d-teal" : "btn-3d-cream"
                  }`}
                >
                  {rg.label}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 mt-4">
              {modalTrips.map((t, idx) => (
                <div
                  key={t.id}
                  className="surface-3d-sub rounded-2xl p-3 flex gap-3 items-center"
                >
                  <img
                    src={t.hero_image}
                    alt={t.title}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src =
                        createScenicFallbackSvg(t.destination, idx);
                    }}
                    className="w-16 h-16 rounded-xl object-cover photo-3d flex-shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700 truncate">
                      {t.province}
                    </div>
                    <div className="text-xs font-bold text-ink-900 truncate">
                      {t.destination}
                    </div>
                    <div className="text-[11px] text-ink-500">
                      {t.duration_days}H{t.duration_nights}M •{" "}
                      <strong className="text-teal-700">
                        {formatShortIDR(t.price_per_pax)}
                      </strong>
                    </div>
                    <div className="flex gap-1.5 mt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setExpanded(false);
                          onSelectDestination(t.province);
                        }}
                        className="text-[10px] font-bold px-2.5 py-1 rounded-full btn-3d-cream"
                      >
                        Lihat
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExpanded(false);
                          onAskAiForDestination(
                            `Carikan open trip ${t.destination} ${t.province} ${t.duration_days} hari ${t.duration_nights} malam untuk 2 orang akhir bulan ini`
                          );
                        }}
                        className="text-[10px] font-bold px-2.5 py-1 rounded-full btn-3d-teal"
                      >
                        Cek Slot
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
