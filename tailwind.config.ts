import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          blue: "#0F52BA",
          "blue-dark": "#0B3D8C",
          "blue-soft": "#EBF3FF",
          "blue-tint": "#F5F9FF",
          gold: "#E69500",
          "gold-dark": "#B87300",
          "gold-soft": "#FFF8EB",
          "gold-ink": "#78350F",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
