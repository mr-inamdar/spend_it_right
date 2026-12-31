/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#09090F',
        surface: '#12101B',
        lavender: '#B99AFF',
        violet: {
          accent: '#8B5CF6',
        },
        ink: {
          primary: '#FFFFFF',
          secondary: '#A8A2B8',
        },
        status: {
          success: '#6EE7B7',
          warning: '#FCD34D',
          danger: '#FDA4AF',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(139, 92, 246, 0.35)',
        'glow-sm': '0 0 18px -4px rgba(185, 154, 255, 0.25)',
        card: '0 12px 40px -12px rgba(0, 0, 0, 0.55), inset 0 1px 0 0 rgba(185, 154, 255, 0.08)',
      },
      backgroundImage: {
        'purple-radial':
          'radial-gradient(ellipse 80% 50% at 20% 0%, rgba(139, 92, 246, 0.16), transparent 60%), radial-gradient(ellipse 60% 45% at 85% 15%, rgba(185, 154, 255, 0.1), transparent 55%)',
      },
    },
  },
  plugins: [],
};
