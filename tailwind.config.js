/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // El Sewedy Institutional Royal Navy Palette
        navy: {
          950: '#041229',
          900: '#061B3A', // Deep Navy Blue (Primary Brand)
          800: '#0B2854', // Dark Navy (Elevated Sections)
          700: '#10356C',
          600: '#184486',
          500: '#2558A3'
        },
        // Premium Gold Accents & Separators
        gold: {
          300: '#ECC572',
          400: '#E5B85B',
          500: '#D9A441', // Premium Gold
          600: '#B88427',
          700: '#936718'
        },
        // Semantic Alert Red (Errors / Rejections only)
        officialRed: {
          300: '#FCA5A5',
          400: '#F87171',
          500: '#DC2626',
          600: '#B91C1C',
          700: '#991B1B'
        },
        // Secondary Institutional Neutrals
        silver: {
          DEFAULT: '#CBD5E1',
          muted: '#64748B',
          secondary: '#475569',
          border: 'rgba(6, 27, 58, 0.12)'
        },
        schoolWhite: '#FFFFFF',
        schoolLight: '#F5F7FB',
        schoolBlue: '#EAF1FA',
        schoolDark: '#061B3A',
        schoolGray: '#D8E1EE'
      },
      fontFamily: {
        sans: ['Cairo', 'Inter', 'Tajawal', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        'navy-card': '0 10px 30px -8px rgba(6, 27, 58, 0.12), 0 2px 8px -2px rgba(6, 27, 58, 0.05)',
        'gold-glow': '0 0 22px rgba(217, 164, 65, 0.24)',
        'surface-dark': '0 18px 42px -12px rgba(3, 12, 27, 0.72)',
      },
      keyframes: {
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      }
    },
  },
  plugins: [],
}
