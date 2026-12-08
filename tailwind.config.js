/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#F0F9F3',
          100: '#DBF0E2',
          200: '#B8E0C6',
          300: '#88C9A1',
          400: '#52AB77',
          500: '#2E8D57',
          600: '#1D7043',
          700: '#14532D',
          800: '#114225',
          900: '#0D351E',
          950: '#061E11',
        },
        cream: {
          50: '#FFFDF9',
          100: '#FAF7F0',
          200: '#F3EDE0',
          300: '#E6DCC8',
        },
        harvest: {
          50: '#FFFBEB',
          100: '#FEF3C7',
          500: '#D97706',
          600: '#B45309',
        },
        chili: {
          50: '#FEF2F2',
          500: '#DC2626',
          600: '#B91C1C',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Tamil"', 'system-ui', 'sans-serif'],
        tamil: ['"Noto Sans Tamil"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(20, 83, 45, 0.07), 0 1px 4px -1px rgba(20, 83, 45, 0.04)',
        card: '0 4px 20px -4px rgba(17, 66, 37, 0.08)',
      },
    },
  },
  plugins: [],
};
