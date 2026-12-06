import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,html}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        /* Brand tokens */
        "navy":           "#101C2C",
        "teal":           "#20B89A",
        "positive":       "#10B981",
        "alert":          "#E54B4B",
        /* Surface scale */
        "surface":        "#F5F7F9",
        "card":           "#FFFFFF",
        "surface-low":    "#ECEEF0",
        "surface-high":   "#E0E3E5",
        /* Text */
        "on-surface":     "#191C1E",
        "muted":          "#64748B",
        "border-soft":    "#E2E8F0",
        /* Semantic helpers (keep Activity tab names from Stitch) */
        "secondary":      "#20B89A",
        "secondary-container": "#74F9D8",
        "on-secondary-container": "#00725E",
        "error":          "#E54B4B",
        "error-container": "#FFDAD6",
        "on-error-container": "#93000A",
        "primary-container": "#101C2C",
        "on-primary":     "#FFFFFF",
        "surface-container-lowest": "#FFFFFF",
        "surface-container-low":    "#F2F4F6",
        "surface-container":        "#ECEEF0",
        "surface-container-high":   "#E6E8EA",
        "surface-container-highest":"#E0E3E5",
        "outline":        "#75777D",
        "outline-variant":"#C5C6CD",
        "primary-fixed":  "#D7E3F9",
        "primary-fixed-dim": "#BBC7DD",
        "secondary-fixed":"#74F9D8",
        "on-secondary-fixed": "#002019",
      },
      fontFamily: {
        sans:  ["Plus Jakarta Sans", "Inter", "sans-serif"],
        inter: ["Inter", "sans-serif"],
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
      boxShadow: {
        "card": "0 4px 20px -2px rgba(16,28,44,0.06)",
        "card-sm": "0 2px 10px rgba(16,28,44,0.04)",
        "nav": "0 -4px 16px rgba(16,28,44,0.04)",
      }
    }
  },
  plugins: [forms, containerQueries],
};
