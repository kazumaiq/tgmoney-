/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: '#090A0F',
          card: '#111420',
          cyan: '#00F0FF',
          purple: '#9D4EDD',
          gold: '#FFB703',
          danger: '#FF2A5F',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'neon-cyan': '0 0 18px rgba(0, 240, 255, 0.35)',
        'neon-purple': '0 0 18px rgba(157, 78, 221, 0.4)',
        'neon-gold': '0 0 22px rgba(255, 183, 3, 0.45)',
      },
    },
  },
  plugins: [],
};
