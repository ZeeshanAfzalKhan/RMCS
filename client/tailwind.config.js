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
        'brass-ink': v('brass-ink'),
        peacock: v('peacock'),
        success: v('success'),
        danger: v('danger'),
        warn: v('warn'),
        last: v('last'), // the latest move, on every board
        p1: v('p1'),
        p2: v('p2'),
        p3: v('p3'),
        p4: v('p4'),
      },
      borderRadius: {
        tile: '0.8rem',
        panel: '1.4rem',
      },
      // Glass depth: rim highlight on top, soft drop shadow below.
      boxShadow: {
        lift: 'inset 0 1px 0 rgb(var(--rim) / calc(var(--rim-alpha) + 0.2)), 0 10px 28px -14px rgb(var(--shadow) / 0.5)',
        tray: 'inset 0 1px 0 rgb(var(--rim) / calc(var(--rim-alpha) + 0.25)), inset 0 -1px 0 rgb(var(--rim) / calc(var(--rim-alpha) * 0.35)), 0 24px 50px -24px rgb(var(--shadow) / 0.65)',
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
        'die-roll': {
          '0%': { transform: 'rotate(-25deg) scale(0.8)', opacity: 0.4 },
          '60%': { transform: 'rotate(12deg) scale(1.06)', opacity: 1 },
          '100%': { transform: 'rotate(0) scale(1)', opacity: 1 },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.3s ease-out both',
        'pulse-soft': 'pulse-soft 1.8s ease-in-out infinite',
        'pop-in': 'pop-in 0.22s cubic-bezier(0.22, 1, 0.36, 1) both',
        'die-roll': 'die-roll 0.45s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
