/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#f0f4ff',
          100: '#e0e9ff',
          200: '#c7d7fe',
          300: '#a4bcfd',
          400: '#7a96fb',
          500: '#5b6ef8',
          600: '#4550ed',
          700: '#3940d2',
          800: '#3035aa',
          900: '#2d3286',
        },
      },
    },
  },
  plugins: [],
}
