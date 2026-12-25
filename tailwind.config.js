/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0A0A0A',
        panel: '#181818',
        raised: '#242424',
        muted: '#A3A3A3',
        line: '#444444',
      },
      fontFamily: { sans: ['Inter', 'Arial', 'sans-serif'] },
      letterSpacing: { label: '0.16em' },
    },
  },
  plugins: [],
}
