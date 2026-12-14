import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';

const THEME_STORAGE_KEY = 'higea_theme_mode';
const ThemeContext = createContext(null);

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleThemeFromPoint = useCallback(
    (originX, originY) => {
      const nextTheme = theme === 'dark' ? 'light' : 'dark';
      if (typeof window === 'undefined' || typeof document === 'undefined') {
        setTheme(nextTheme);
        return;
      }

      const x = typeof originX === 'number' ? originX : window.innerWidth - 36;
      const y = typeof originY === 'number' ? originY : window.innerHeight - 36;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

      // Animación nativa de burbuja circular expansiva (Chrome, Edge, Android WebView moderno)
      if (!reduceMotion && typeof document.startViewTransition === 'function') {
        try {
          const transition = document.startViewTransition(() => {
            flushSync(() => {
              setTheme(nextTheme);
            });
            document.documentElement.setAttribute('data-theme', nextTheme);
          });

          transition.ready
            .then(() => {
              document.documentElement.animate(
                {
                  clipPath: [
                    `circle(0px at ${x}px ${y}px)`,
                    `circle(${endRadius}px at ${x}px ${y}px)`,
                  ],
                },
                {
                  duration: 560,
                  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  pseudoElement: '::view-transition-new(root)',
                }
              );
            })
            .catch(() => {});
          return;
        } catch {
          // continuar al respaldo animado
        }
      }

      // Respaldo de burbuja expansiva para navegadores sin View Transitions API
      if (!reduceMotion) {
        const bubble = document.createElement('div');
        bubble.className = 'higea-theme-bubble-fallback';
        bubble.style.setProperty('--bx', `${x}px`);
        bubble.style.setProperty('--by', `${y}px`);
        bubble.style.setProperty('--br', `${endRadius}px`);
        bubble.style.backgroundColor = nextTheme === 'dark' ? '#111827' : '#F8FAFC';
        document.body.appendChild(bubble);

        window.setTimeout(() => {
          setTheme(nextTheme);
        }, 210);
        window.setTimeout(() => {
          bubble.remove();
        }, 560);
        return;
      }

      setTheme(nextTheme);
    },
    [theme]
  );

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleThemeFromPoint,
    }),
    [theme, toggleThemeFromPoint]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme debe utilizarse dentro de ThemeProvider.');
  }
  return ctx;
}
