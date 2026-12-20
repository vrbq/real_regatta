/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ocean: {
          950: "#050d1a",
          900: "#0a1628",
          800: "#102340",
          700: "#18335c",
        },
      },
    },
  },
  plugins: [],
};
