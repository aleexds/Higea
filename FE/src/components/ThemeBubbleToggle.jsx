import React, { useRef } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function ThemeBubbleToggle() {
  const { isDark, toggleThemeFromPoint } = useTheme();
  const btnRef = useRef(null);

  const handleClick = (e) => {
    const rect = btnRef.current?.getBoundingClientRect?.();
    const x = rect ? rect.left + rect.width / 2 : e.clientX;
    const y = rect ? rect.top + rect.height / 2 : e.clientY;
    toggleThemeFromPoint(x, y);
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={handleClick}
      className="higea-theme-toggle-fab"
      aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      title={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
    >
      <span className="higea-theme-toggle-icon" aria-hidden="true">
        {isDark ? <Sun size={18} strokeWidth={2.2} /> : <Moon size={18} strokeWidth={2.2} />}
      </span>
    </button>
  );
}
