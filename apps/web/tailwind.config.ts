import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "sans-serif"],
        display: ["var(--font-space-grotesk)", "Space Grotesk", "sans-serif"],
        mono: ["var(--font-ibm-plex-mono)", "IBM Plex Mono", "monospace"],
      },
      colors: {
        /* SupplyWise design tokens */
        paper: "var(--paper)",
        surface: "var(--surface)",
        ink: "var(--ink)",
        "sw-slate": "var(--slate)",
        "slate-soft": "var(--slate-soft)",
        "accent-orange": "var(--accent)",
        "accent-soft": "var(--accent-soft)",
        teal: "var(--teal)",
        "teal-soft": "var(--teal-soft)",
        line: "var(--line)",

        /* shadcn compat */
        background: "var(--background)",
        foreground: "var(--foreground)",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent-ui)",
          foreground: "var(--accent-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        chart: {
          1: "hsl(var(--chart-1))",
          2: "hsl(var(--chart-2))",
          3: "hsl(var(--chart-3))",
          4: "hsl(var(--chart-4))",
          5: "hsl(var(--chart-5))",
        },
      },
      borderColor: {
        DEFAULT: "var(--line)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      outlineColor: {
        DEFAULT: "var(--accent)",
      },
      ringColor: {
        DEFAULT: "var(--accent)",
      },
      boxShadow: {
        sw: "var(--shadow)",
        "sw-lg": "0 12px 32px -12px rgba(27,42,60,.2)",
        "sw-hover": "0 12px 28px -8px rgba(27,42,60,.18)",
        "accent-glow": "0 4px 16px -2px rgba(255,106,61,.35)",
      },
      animation: {
        "slide-up": "slide-up 0.5s cubic-bezier(0.22,1,0.36,1) both",
        "fade-in": "fade-in 0.4s ease both",
        "slide-in-right": "slide-in-right 0.3s cubic-bezier(0.22,1,0.36,1) both",
        "slide-out-right": "slide-out-right 0.25s ease both",
        "pulse-dot": "pulse-dot 2.5s ease-in-out infinite",
        "float-1": "float-crate-1 3s ease-in-out infinite",
        "float-2": "float-crate-2 3.5s ease-in-out infinite",
        "float-3": "float-crate-3 2.8s ease-in-out infinite",
        "scan-line": "scan-line 3s ease-in-out infinite",
        "toast-in": "toast-slide-up 0.35s cubic-bezier(0.22,1,0.36,1) both",
        "toast-out": "toast-slide-down 0.25s ease both",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
