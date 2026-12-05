/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#06080e',
          900: '#0b0f19',
          800: '#111726',
          700: '#1c2438',
        },
        luxe: {
          accent: '#10b981',
          cyan: '#06b6d4',
          purple: '#8b5cf6',
          gold: '#f59e0b',
        }
      }
    },
  },
  plugins: [],
};
