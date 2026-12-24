"use client";

import React from "react";

export function BrandLogo({
  onClick,
  showTagline = true,
  compact = false,
}: {
  onClick?: () => void;
  showTagline?: boolean;
  compact?: boolean;
}) {
  const content = (
    <div className="inline-flex items-center gap-3 text-left">
      <img
        src="/logo-mark.png"
        alt="ONE TRIV Logo"
        className={`${
          compact ? "w-10 h-10" : "w-11 h-11 sm:w-12 sm:h-12"
        } object-contain flex-shrink-0 drop-shadow-[0_4px_10px_rgba(46,152,137,0.32)]`}
      />
      <div>
        <div
          className={`font-sans font-extrabold tracking-tight leading-none ${
            compact ? "text-lg" : "text-xl sm:text-2xl"
          }`}
        >
          <span className="text-[#1D3330]">ONE</span>
          <span className="text-[#2E9889]">TRIV</span>
        </div>
        {showTagline && (
          <div className="text-[11px] sm:text-xs font-bold text-ink-600 mt-1">
            Satu Tujuan, Satu Perjalanan
          </div>
        )}
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="hover:-translate-y-0.5 transition focus:outline-none"
      >
        {content}
      </button>
    );
  }

  return content;
}
