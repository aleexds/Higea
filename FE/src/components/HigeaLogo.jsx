import React from 'react';

/**
 * Emblema Oficial de Higea — Libro de Marca:
 * Vara de Esculapio minimalista inscrita en aro geométrico fino + HIGEA en Light (300).
 * Soporta variantes positive (sobre claro) y negative (sobre oscuro #0F172A).
 */
export function HigeaIsotype({ size = 40, variant = 'positive', className = '' }) {
  const strokeMain = variant === 'negative' ? '#FFFFFF' : '#0D9488';
  const ringStroke = variant === 'negative' ? 'rgba(255, 255, 255, 0.24)' : 'rgba(13, 148, 136, 0.22)';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Aro geométrico fino */}
      <circle cx="32" cy="32" r="29" stroke={ringStroke} strokeWidth="1.4" />
      {/* Bastón vertical de Esculapio */}
      <line
        x1="32"
        y1="12"
        x2="32"
        y2="52"
        stroke={strokeMain}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Remate superior sutil */}
      <circle cx="32" cy="12" r="1.8" fill={strokeMain} />
      {/* Serpiente de trazo fluido */}
      <path
        d="M36.5 17.5C28.5 17.5 22.5 21.5 22.5 26C22.5 30.8 41.5 33.2 41.5 39C41.5 43.8 36 47 28 46.5"
        stroke={strokeMain}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function HigeaLogo({
  variant = 'positive',
  size = 'md',
  showSlogan = false,
  className = '',
}) {
  const sizes = {
    sm: { icon: 30, text: '1.05rem', gap: '0.6rem' },
    md: { icon: 38, text: '1.25rem', gap: '0.75rem' },
    lg: { icon: 64, text: 'clamp(2.25rem, 6vw, 4.25rem)', gap: '1.15rem' },
  };
  const cfg = sizes[size] || sizes.md;
  const textColor = variant === 'negative' ? '#FFFFFF' : '#0D9488';
  const dividerColor = variant === 'negative' ? 'rgba(255,255,255,0.22)' : 'rgba(13,148,136,0.28)';
  const sloganColor = variant === 'negative' ? 'rgba(248,250,252,0.78)' : '#0D9488';

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: cfg.gap,
        userSelect: 'none',
      }}
    >
      <HigeaIsotype size={cfg.icon} variant={variant} />
      <span
        className="higea-wordmark"
        style={{
          fontSize: cfg.text,
          color: textColor,
          lineHeight: 1,
        }}
      >
        HIGEA
      </span>
      {showSlogan && (
        <>
          <span
            aria-hidden="true"
            style={{
              width: '1px',
              height: '1.6rem',
              backgroundColor: dividerColor,
              marginInline: '0.35rem',
            }}
          />
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 300,
              fontSize: '0.9rem',
              color: sloganColor,
              letterSpacing: '0.02em',
            }}
          >
            Inteligencia clínica, cercanía humana.
          </span>
        </>
      )}
    </span>
  );
}
