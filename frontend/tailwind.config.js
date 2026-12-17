/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#FAF9F7",
        surface: "#FFFFFF",
        ink: "#1C1C1C",
        muted: "#6B7280",
        divider: "#E6E5E0",
        accent: "#D95D39",
        verified: "#0F766E",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
