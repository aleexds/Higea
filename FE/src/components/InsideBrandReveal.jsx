import React from 'react';

/**
 * Pantalla interior dentro de la cabeza 3D:
 * Únicamente el nombre oficial HIGEA (Light 300 del Libro de Marca) con fade-in elegante,
 * seguido un instante después por el eslogan. Sin botones, sin navbar, sin distracciones.
 */
export default function InsideBrandReveal({ titleProgress = 0, sloganProgress = 0 }) {
  const t = Math.max(0, Math.min(1, titleProgress));
  const s = Math.max(0, Math.min(1, sloganProgress));

  const titleTranslateY = (1 - t) * 22;
  const titleScale = 0.95 + t * 0.05;
  const sloganTranslateY = (1 - s) * 16;

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 20,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        paddingInline: '1.5rem',
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      <h1
        className="higea-wordmark"
        style={{
          margin: 0,
          fontSize: 'clamp(3.25rem, 11vw, 7.25rem)',
          fontWeight: 300,
          letterSpacing: '0.36em',
          paddingLeft: '0.36em',
          color: '#FFFFFF',
          lineHeight: 1.05,
          opacity: t,
          transform: `translate3d(0, ${titleTranslateY}px, 0) scale(${titleScale})`,
          transition: 'opacity 220ms var(--ease-out-expo), transform 220ms var(--ease-out-expo)',
          textShadow: '0 10px 48px rgba(20, 184, 166, 0.35)',
        }}
      >
        HIGEA
      </h1>

      <p
        style={{
          marginTop: '1.65rem',
          marginBottom: 0,
          fontFamily: 'var(--font-display)',
          fontWeight: 300,
          fontSize: 'clamp(1rem, 2.2vw, 1.45rem)',
          color: 'rgba(204, 251, 241, 0.9)',
          letterSpacing: '0.08em',
          opacity: s,
          transform: `translate3d(0, ${sloganTranslateY}px, 0)`,
          transition: 'opacity 260ms var(--ease-out-expo), transform 260ms var(--ease-out-expo)',
        }}
      >
        Inteligencia clínica, cercanía humana.
      </p>
    </div>
  );
}
