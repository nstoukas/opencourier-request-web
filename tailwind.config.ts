import type { Config } from 'tailwindcss'
import { opencourierTheme } from './src/tailwind-config/opencourier-theme'

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      // The design's colours, corners and sizes, generated from its tokens (spec 0082). `...` copies every
      // key of that object into this one, so a design change never needs an edit here.
      ...opencourierTheme,
      minWidth: {
        modal: '520px',
      },
      width: {
        'large-modal': '750px',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
}

export default config
