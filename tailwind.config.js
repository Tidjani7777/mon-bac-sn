/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0f172a',
          emerald: '#059669',
          gold: '#d97706'
        }
      }
    }
  },
  plugins: []
};
