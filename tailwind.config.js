/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#c8102e", dark: "#9b0d24", light: "#fdecef" },
        navy: { DEFAULT: "#1d4a86", dark: "#153767", deep: "#0f2a52", light: "#e8eef8" },
      },
    },
  },
  plugins: [],
};
