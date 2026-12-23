import type { Config } from 'tailwindcss';

/**
 * Fadiva design tokens.
 *
 * Brand: dark charcoal/graphite ground, warm gold/amber accent, elegant serif
 * display for headings paired with a clean sans for body. The admin area reuses
 * the same `gold` accent but on a light neutral surface for legibility.
 */
const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        // Core brand surfaces
        charcoal: {
          DEFAULT: '#161513',
          50: '#f6f5f3',
          100: '#e7e4df',
          800: '#26241f',
          900: '#1b1a17',
          950: '#100f0d',
        },
        gold: {
          DEFAULT: '#c9973a',
          50: '#fbf5e9',
          100: '#f3e4c4',
          200: '#e7c98a',
          300: '#dcae56',
          400: '#c9973a',
          500: '#b07f2c',
          600: '#8c6321',
          700: '#69491a',
          800: '#463012',
          900: '#2c1e0b',
        },
        // Semantic tokens driven by CSS variables (see globals.css) so the
        // public (dark) and admin (light) themes can share components.
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--surface-2) / <alpha-value>)',
        'surface-3': 'rgb(var(--surface-3) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        foreground: 'rgb(var(--foreground) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-fg': 'rgb(var(--accent-fg) / <alpha-value>)',
        success: 'rgb(var(--success) / <alpha-value>)',
        warning: 'rgb(var(--warning) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
      },
      fontFamily: {
        // Wired up in src/app/layout.tsx via next/font.
        display: ['var(--font-display-dots)', 'var(--font-display-ext)', 'var(--font-display-latin)', 'Georgia', 'serif'],
        sans: ['var(--font-sans-dots)', 'var(--font-sans-ext)', 'var(--font-sans-latin)', 'system-ui', 'sans-serif'],
      },
      letterSpacing: {
        display: '0.18em',
      },
      borderRadius: {
        card: '0.5rem',
      },
      boxShadow: {
        card: '0 1px 2px rgb(0 0 0 / 0.06), 0 8px 24px -12px rgb(0 0 0 / 0.35)',
        'gold-glow': '0 0 0 1px rgb(201 151 58 / 0.35), 0 8px 30px -10px rgb(201 151 58 / 0.35)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.3s ease-out both',
      },
    },
  },
  plugins: [],
};

export default config;
