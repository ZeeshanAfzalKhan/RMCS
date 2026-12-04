/** @type {import('tailwindcss').Config} */

// Every colour is a CSS variable (RGB channels) defined in src/index.css, so the
// whole UI switches between the day (paper) and evening (walnut) themes at once.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      screens: {
        // Phones held sideways: wide enough for desktop layouts, but very short.
        short: { raw: '(max-height: 500px) and (orientation: landscape)' },
      },
      fontFamily: {
        display: ['"Cinzel"', 'Georgia', 'serif'],
        body: ['"Alegreya Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        bg: v('bg'),
        'bg-deep': v('bg-deep'),
        surface: v('surface'),
        'surface-2': v('surface-2'),
        line: v('line'),
        ink: v('ink'),
        muted: v('muted'),
        lacquer: v('lacquer'),
        'lacquer-deep': v('lacquer-deep'),
        'on-lacquer': v('on-lacquer'),
        brass: v('brass'),
        peacock: v('peacock'),
        success: v('success'),
        danger: v('danger'),
        warn: v('warn'),
        p1: v('p1'),
        p2: v('p2'),
        p3: v('p3'),
        p4: v('p4'),
      },
      borderRadius: {
        tile: '0.625rem',
        panel: '1rem',
      },
      boxShadow: {
        lift: '0 1px 0 rgb(var(--line) / 0.6), 0 8px 24px -12px rgb(var(--shadow) / 0.45)',
        tray: 'inset 0 1px 0 rgb(255 255 255 / 0.25), 0 18px 40px -22px rgb(var(--shadow) / 0.7)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: 0, transform: 'translateY(6px)' },
          to: { opacity: 1, transform: 'translateY(0)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.45 },
        },
        'pop-in': {
          '0%': { transform: 'scale(0.94)', opacity: 0 },
          '100%': { transform: 'scale(1)', opacity: 1 },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.3s ease-out both',
        'pulse-soft': 'pulse-soft 1.8s ease-in-out infinite',
        'pop-in': 'pop-in 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
