import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ivory: {
          50: "#FAF9F5",
          100: "#F4F2EC",
          200: "#EAE6DC",
          300: "#DDD7C8",
        },
        teal: {
          50: "#EFF8F7",
          100: "#D7EEEB",
          200: "#B0DDD8",
          500: "#2D867F",
          600: "#226D68",
          700: "#1B5955",
          800: "#154744",
          900: "#103735",
        },
        ink: {
          900: "#192322",
          700: "#3C4A48",
          500: "#687775",
          400: "#8C9A98",
        },
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Playfair Display", "Georgia", "serif"],
        sans: ["var(--font-sans)", "Plus Jakarta Sans", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 14px 36px -10px rgba(25, 35, 34, 0.08), 0 4px 12px -2px rgba(25, 35, 34, 0.04)",
        float: "0 20px 45px -12px rgba(25, 55, 53, 0.16), 0 6px 16px -4px rgba(25, 35, 34, 0.06)",
        teal: "0 12px 28px -6px rgba(34, 109, 104, 0.36)",
      },
    },
  },
  plugins: [],
};

export default config;
