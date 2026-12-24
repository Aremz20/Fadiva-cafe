import type { Config } from 'tailwindcss';

/**
 * Fadiva design tokens.
 *
 * Brand: white, black and yellow, taken from Fadiva's flyers. `brand` is the
 * yellow and is only ever a background: as text on white it cannot be read.
 * `accent` is the strongest text colour of the surface it sits on.
 */
const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        // Semantic tokens driven by CSS variables (see globals.css) so the
        // same components work on white and inside a black `.theme-ink` block.
        surface: 'rgb(var(--surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--surface-2) / <alpha-value>)',
        'surface-3': 'rgb(var(--surface-3) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)',
        foreground: 'rgb(var(--foreground) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-fg': 'rgb(var(--accent-fg) / <alpha-value>)',
        brand: 'rgb(var(--brand) / <alpha-value>)',
        'brand-fg': 'rgb(var(--brand-fg) / <alpha-value>)',
        success: 'rgb(var(--success) / <alpha-value>)',
        warning: 'rgb(var(--warning) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
      },
      fontFamily: {
        // Wired up in src/app/layout.tsx via next/font.
        display: ['var(--font-display-dots)', 'var(--font-display-ext)', 'var(--font-display-latin)', 'system-ui', 'sans-serif'],
        slogan: ['var(--font-slogan)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans-dots)', 'var(--font-sans-ext)', 'var(--font-sans-latin)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '0.625rem',
      },
      boxShadow: {
        card: '0 1px 2px rgb(0 0 0 / 0.05)',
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
