"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import { DailyWeatherItem, WeatherForecastResult } from "@/lib/types";

interface DestinationCoords {
  name: string;
  lat: number;
  lng: number;
}

const WEATHER_DESTINATIONS: DestinationCoords[] = [
  { name: "Bali", lat: -8.7278, lng: 115.5444 },
  { name: "Labuan Bajo (NTT)", lat: -8.4964, lng: 119.8877 },
  { name: "Raja Ampat (Papua)", lat: -0.5567, lng: 130.6545 },
  { name: "Sabang (Aceh)", lat: 5.8897, lng: 95.3164 },
  { name: "Danau Toba (Sumut)", lat: 2.6114, lng: 98.7966 },
  { name: "Sukabumi (Jabar)", lat: -7.1774, lng: 106.4628 },
  { name: "Karimunjawa (Jateng)", lat: -5.8414, lng: 110.4375 },
  { name: "Bromo (Jatim)", lat: -7.9425, lng: 112.953 },
  { name: "Derawan (Kaltim)", lat: 2.2839, lng: 118.2435 },
  { name: "Wakatobi (Sultra)", lat: -5.3186, lng: 123.5861 },
  { name: "Banda Neira (Maluku)", lat: -4.5244, lng: 129.8975 },
  { name: "Merauke (Papua Sel.)", lat: -8.4932, lng: 140.4018 },
];

/**
 * 3D Volumetric Clay Weather Icons (Sun sphere, puffy 3D clouds, rain droplets)
 */
function Weather3DIcon({
  type = "sunny",
  large = false,
}: {
  type?: DailyWeatherItem["icon"];
  large?: boolean;
}) {
  const size = large ? "w-16 h-16" : "w-8 h-8";

  if (type === "sunny") {
    return (
      <svg viewBox="0 0 80 80" className={`${size} drop-shadow-[0_8px_12px_rgba(251,191,36,0.4)]`}>
        <defs>
          <radialGradient id="sunSphere" cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#FFF7AE" />
            <stop offset="45%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#EA580C" />
          </radialGradient>
        </defs>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <rect
            key={deg}
            x="37"
            y="5"
            width="6"
            height="12"
            rx="3"
            fill="#FDE047"
            transform={`rotate(${deg} 40 40)`}
          />
        ))}
        <circle cx="40" cy="40" r="19" fill="url(#sunSphere)" />
        <ellipse cx="34" cy="32" rx="6" ry="3.5" fill="#FFFFFF" opacity="0.55" />
      </svg>
    );
  }

  if (type === "rain" || type === "storm") {
    return (
      <svg viewBox="0 0 80 80" className={`${size} drop-shadow-[0_6px_10px_rgba(15,23,42,0.3)]`}>
        <defs>
          <radialGradient id="cloudRain" cx="40%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#94A3B8" />
          </radialGradient>
        </defs>
        <circle cx="30" cy="38" r="14" fill="url(#cloudRain)" />
        <circle cx="46" cy="34" r="16" fill="url(#cloudRain)" />
        <rect x="22" y="36" width="38" height="16" rx="8" fill="url(#cloudRain)" />
        <line x1="30" y1="57" x2="26" y2="66" stroke="#7DD3FC" strokeWidth="4" strokeLinecap="round" />
        <line x1="42" y1="57" x2="38" y2="66" stroke="#7DD3FC" strokeWidth="4" strokeLinecap="round" />
        <line x1="54" y1="57" x2="50" y2="66" stroke="#7DD3FC" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }

  // partly-cloudy or cloudy
  return (
    <svg viewBox="0 0 80 80" className={`${size} drop-shadow-[0_6px_10px_rgba(15,23,42,0.28)]`}>
      <defs>
        <radialGradient id="miniSun" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
        <radialGradient id="puffyCloud" cx="38%" cy="25%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </radialGradient>
      </defs>
      {type === "partly-cloudy" && <circle cx="50" cy="27" r="13" fill="url(#miniSun)" />}
      <circle cx="29" cy="43" r="13" fill="url(#puffyCloud)" />
      <circle cx="44" cy="39" r="15" fill="url(#puffyCloud)" />
      <rect x="20" y="42" width="38" height="15" rx="7.5" fill="url(#puffyCloud)" />
    </svg>
  );
}

export function WeatherWidget({
  selectedDestination,
  onDestinationChange,
}: {
  selectedDestination?: string;
  onDestinationChange?: (dest: string) => void;
}) {
  const [activeDest, setActiveDest] = useState<DestinationCoords>(
    () =>
      WEATHER_DESTINATIONS.find((d) => d.name === selectedDestination) ||
      WEATHER_DESTINATIONS[0]
  );
  const [openMenu, setOpenMenu] = useState(false);
  const [forecast, setForecast] = useState<WeatherForecastResult | null>(null);

  useEffect(() => {
    if (selectedDestination) {
      const match = WEATHER_DESTINATIONS.find((d) =>
        selectedDestination.toLowerCase().includes(d.name.toLowerCase())
      );
      if (match && match.name !== activeDest.name) {
        setActiveDest(match);
      }
    }
  }, [selectedDestination, activeDest.name]);

  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/weather?destination=${encodeURIComponent(activeDest.name)}&lat=${
        activeDest.lat
      }&lng=${activeDest.lng}&days=5`
    )
      .then((r) => r.json())
      .then((data: WeatherForecastResult) => {
        if (!cancelled) setForecast(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeDest]);

  const primary = forecast?.daily?.[0];
  const displayTemp = forecast?.current_temp ?? primary?.temp_max ?? 28;
  const displayCond = forecast?.current_condition ?? primary?.condition ?? "Cerah";
  const todayFormatted = new Date().toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <Tilt3DCard maxTilt={5} className="teal-3d-card rounded-[30px] p-5 text-white relative z-20">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="float-3d">
            <Weather3DIcon type={primary?.icon || "sunny"} large />
          </div>
          <div>
            <div className="text-4xl font-extrabold tracking-tight leading-none drop-shadow">
              {displayTemp}°
            </div>
            <div className="text-sm text-teal-100 mt-1 font-medium">
              {displayCond}
            </div>
          </div>
        </div>

        <div className="text-right relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu((v) => !v);
            }}
            className="inline-flex items-center gap-1 text-sm font-bold bg-white/15 hover:bg-white/25 px-3.5 py-1.5 rounded-full shadow-inner transition"
          >
            <span>{activeDest.name}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <div className="text-xs text-teal-100/90 mt-1.5">{todayFormatted}</div>

          {openMenu && (
            <div className="absolute right-0 mt-2 w-48 max-h-64 overflow-y-auto rounded-2xl surface-3d text-ink-900 py-1.5 z-50 text-left">
              {WEATHER_DESTINATIONS.map((d) => (
                <button
                  key={d.name}
                  type="button"
                  onClick={() => {
                    setActiveDest(d);
                    setOpenMenu(false);
                    onDestinationChange?.(d.name);
                  }}
                  className={`w-full px-3.5 py-2 text-xs font-semibold hover:bg-teal-50 transition ${
                    d.name === activeDest.name ? "text-teal-700" : "text-ink-700"
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1.5 mt-4 pt-3.5 border-t border-white/15 text-center">
        {(
          forecast?.daily?.slice(0, 5) || [
            { date: "1", label: "Now", temp_max: 28, icon: "sunny" as const },
            { date: "2", label: "Besok", temp_max: 29, icon: "partly-cloudy" as const },
            { date: "3", label: "H+2", temp_max: 28, icon: "partly-cloudy" as const },
            { date: "4", label: "H+3", temp_max: 27, icon: "cloudy" as const },
            { date: "5", label: "H+4", temp_max: 26, icon: "sunny" as const },
          ]
        ).map((item, idx) => (
          <div
            key={item.date}
            className="flex flex-col items-center gap-1 py-1.5 rounded-2xl bg-black/10 border border-white/10"
          >
            <span className="text-[11px] text-teal-100 font-medium">
              {idx === 0 ? "Now" : item.label.split(",")[0]}
            </span>
            <Weather3DIcon type={item.icon} />
            <span className="text-xs font-bold">{item.temp_max}°</span>
          </div>
        ))}
      </div>
    </Tilt3DCard>
  );
}
