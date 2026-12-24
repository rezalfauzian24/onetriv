export function formatIDR(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

export function formatShortIDR(amount: number): string {
  if (amount >= 1_000_000) {
    const jt = amount / 1_000_000;
    return `Rp${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(2).replace(/0$/, "").replace(".", ",")} jt`;
  }
  if (amount >= 1_000) {
    return `Rp${Math.round(amount / 1_000)} rb`;
  }
  return formatIDR(amount);
}

export function formatDateID(isoDate?: string | null): string {
  if (!isoDate) return "-";
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function createScenicFallbackSvg(label: string, variant = 0): string {
  const palettes = [
    ["#1B5E5A", "#2D8A83", "#88C9C0", "#F3E9D2"],
    ["#154B52", "#267984", "#72B9C4", "#F5DFC5"],
    ["#1E5B4F", "#388E7C", "#9BD6C8", "#F6E7CB"],
  ];
  const [c1, c2, c3, c4] = palettes[variant % palettes.length];
  const safeLabel = label.replace(/[<>&"']/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${c3}"/>
        <stop offset="55%" stop-color="${c4}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="560" fill="url(#sky)"/>
    <circle cx="620" cy="130" r="56" fill="#FFF8E7" opacity="0.85"/>
    <path d="M0 350 Q180 230 340 330 T720 300 L800 330 L800 560 L0 560 Z" fill="${c2}" opacity="0.85"/>
    <path d="M0 410 Q240 310 470 400 T800 380 L800 560 L0 560 Z" fill="${c1}"/>
    <text x="48" y="505" fill="#FAF9F5" font-family="Georgia, serif" font-size="34" font-weight="bold">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
