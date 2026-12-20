/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        glilot: {
          navy: '#0B162C',
          slate: '#1C2E4A',
          accent: '#0F766E',
          mint: '#10B981',
          gold: '#D97706'
        }
      }
    }
  },
  plugins: []
};
