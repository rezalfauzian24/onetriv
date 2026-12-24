"use client";

import React, { useRef, useState } from "react";

export function Tilt3DCard({
  children,
  className = "",
  maxTilt = 6,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  onClick?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({
    transform: "perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0px)",
    transition: "transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1)",
  });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    const rotY = px * maxTilt * 2;
    const rotX = -py * maxTilt * 2;
    setStyle({
      transform: `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(
        2
      )}deg) translateY(-3px)`,
      transition: "transform 0.08s ease-out",
    });
  };

  const handleLeave = () => {
    setStyle({
      transform: "perspective(1100px) rotateX(0deg) rotateY(0deg) translateY(0px)",
      transition: "transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1)",
    });
  };

  return (
    <div
      ref={ref}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ ...style, transformStyle: "preserve-3d" }}
      className={className}
    >
      {children}
    </div>
  );
}
