/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        brand: {
          DEFAULT: '#FC8019',
          hover: '#E86F0A',
          soft: '#FFF3E8',
        },
        cream: {
          DEFAULT: '#FFFBF7',
          alt: '#FFF5EA',
        },
        charcoal: '#1C1C1E',
      },
    },
  },
  plugins: [],
};
